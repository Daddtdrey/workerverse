import { randomBytes } from 'node:crypto';
import type { Failure, User } from './accounts.ts';
import type { Db } from './db.ts';
import { MAX_FILE_BYTES, MAX_WORK_PHOTOS, type FileKind } from './options.ts';
import { discard, store } from './storage.ts';

export type StoredFile = { id: string; kind: FileKind; name: string };

const MAX_UPLOADS_PER_DAY = 30;
const DAY = 86_400_000;
export const contentType = (kind: FileKind) => (kind === 'cv' ? 'application/pdf' : 'image/jpeg');
const storageKey = (userId: number, id: string, kind: FileKind) => `workers/${userId}/${id}.${kind === 'cv' ? 'pdf' : 'jpg'}`;
const isKind = (kind: string): kind is FileKind => ['photo', 'cv', 'work'].includes(kind);

/** Judged by the file's first bytes. Its name and declared type can be faked. */
const looksRight = (kind: FileKind, bytes: Buffer) =>
  kind === 'cv' ? bytes.subarray(0, 5).toString('latin1') === '%PDF-' : bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));

/** Saves an upload. A new profile photo or CV replaces the old one; work photos add up to a limit. */
export async function addFile(db: Db, userId: number, kind: string, rawName: string, bytes: Buffer): Promise<Failure | { id: string }> {
  if (!isKind(kind)) return { error: 'Choose a photo or a CV.' };
  if (bytes.length > MAX_FILE_BYTES) return { error: 'That file is too big. The limit is 4 MB.' };
  if (!looksRight(kind, bytes)) return { error: kind === 'cv' ? 'Your CV needs to be a PDF file.' : 'That photo could not be read. Try a JPG or PNG.' };
  const tooMany = { error: `You can add up to ${MAX_WORK_PHOTOS} photos of your work. Remove one first.` };
  if (kind === 'work' && (await listFiles(db, userId)).filter((f) => f.kind === 'work').length >= MAX_WORK_PHOTOS) return tooMany;

  const now = Date.now();
  await db.prepare('DELETE FROM uploads WHERE at < ?').run(now - DAY);
  const counted = await db
    .prepare('INSERT INTO uploads (user_id, at) SELECT ?, ? WHERE (SELECT count(*) FROM uploads WHERE user_id = ?) < ?')
    .run(userId, now, userId, MAX_UPLOADS_PER_DAY);
  if (!counted.changes) return { error: 'You have added a lot of files today. Try again tomorrow.' };

  const id = randomBytes(16).toString('hex');
  const key = storageKey(userId, id, kind);
  const name = rawName.replace(/[\p{C}/\\]/gu, '').trim().slice(0, 100) || (kind === 'cv' ? 'CV.pdf' : 'Photo');
  await store(key, bytes, contentType(kind));
  let replaced: string[] | null;
  try {
    replaced = await db.transaction(async (tx) => {
      const old = kind === 'work' ? [] : await tx.prepare('DELETE FROM files WHERE user_id = ? AND kind = ? RETURNING id').all(userId, kind);
      const { changes } = await tx
        .prepare(
          `INSERT INTO files (id, user_id, kind, name, created_at) SELECT ?, ?, ?, ?, ?
           WHERE (SELECT count(*) FROM files WHERE user_id = ? AND kind = ?) < ?`,
        )
        .run(id, userId, kind, name, new Date().toISOString(), userId, kind, kind === 'work' ? MAX_WORK_PHOTOS : 1);
      return changes ? old.map((row) => storageKey(userId, String(row.id), kind)) : null;
    });
  } catch (error) {
    await discard([key]);
    throw error;
  }
  await discard(replaced ?? [key]);
  return replaced ? { id } : tooMany;
}

export async function removeFile(db: Db, userId: number, id: string) {
  const row = await db.prepare('DELETE FROM files WHERE id = ? AND user_id = ? RETURNING kind').get(id, userId);
  if (row) await discard([storageKey(userId, id, row.kind as FileKind)]);
  return Boolean(row);
}

export async function listFiles(db: Db, userId: number) {
  return (await db.prepare('SELECT id, kind, name FROM files WHERE user_id = ? ORDER BY created_at, id').all(userId)) as StoredFile[];
}

/** Only the worker who added a file, or an admin, may open it. */
export async function findFileFor(db: Db, viewer: User, id: string) {
  const row = await db
    .prepare('SELECT f.kind, f.user_id, u.name AS owner FROM files f JOIN users u ON u.id = f.user_id WHERE f.id = ?')
    .get(id);
  if (!row || (viewer.role !== 'admin' && row.user_id !== viewer.id)) return null;
  const kind = row.kind as FileKind;
  return { kind, owner: String(row.owner), key: storageKey(Number(row.user_id), id, kind) };
}

/** Deletes every file belonging to these workers. Call before deleting the accounts themselves. */
export async function removeAllFiles(db: Db, userIds: number[]) {
  for (const userId of userIds) {
    const rows = await db.prepare('DELETE FROM files WHERE user_id = ? RETURNING id, kind').all(userId);
    await discard(rows.map((r) => storageKey(userId, String(r.id), r.kind as FileKind)));
    await db.prepare('DELETE FROM uploads WHERE user_id = ?').run(userId);
  }
}
