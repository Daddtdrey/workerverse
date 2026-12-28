import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { del, get, put } from '@vercel/blob';

/** Private Vercel Blob storage when connected, otherwise a folder on this computer. */
const online = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
// The comments stop the build from bundling the whole project because of these paths.
const local = (key: string) =>
  path.join(/* turbopackIgnore: true */ process.env.FILES_PATH || path.join(/* turbopackIgnore: true */ process.cwd(), 'data', 'files'), key);

/** False on Vercel until a Blob store is connected. Uploads stay hidden until then. */
export const storageReady = () => online() || !process.env.VERCEL;

export async function store(key: string, bytes: Buffer, contentType: string) {
  if (online()) {
    await put(key, bytes, { access: 'private', contentType, addRandomSuffix: false });
    return;
  }
  if (!storageReady()) throw new Error('No file storage is connected.');
  await mkdir(path.dirname(local(key)), { recursive: true });
  await writeFile(local(key), bytes);
}

export async function load(key: string): Promise<ReadableStream<Uint8Array> | Uint8Array<ArrayBuffer> | null> {
  if (online()) return (await get(key, { access: 'private' }))?.stream ?? null;
  return readFile(local(key)).then((bytes) => new Uint8Array(bytes), (error) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
}

/** Best effort: the file is already unreachable once its database row is gone. */
export async function discard(keys: string[]) {
  try {
    if (!keys.length) return;
    if (online()) await del(keys);
    else await Promise.all(keys.map((key) => rm(local(key), { force: true })));
  } catch (error) {
    console.error('Could not delete stored files:', keys, error);
  }
}
