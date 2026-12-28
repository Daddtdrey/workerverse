import { addFile } from '@/lib/files.ts';
import { getDb } from '@/lib/db.ts';
import { MAX_FILE_BYTES } from '@/lib/options.ts';
import { currentUser } from '@/lib/session.ts';
import { storageReady } from '@/lib/storage.ts';

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Stops reading as soon as the upload is over the limit. */
async function readBody(request: Request) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.length;
    if (size > MAX_FILE_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return fail('Log in again to add files.', 401);
  if (user.role !== 'worker') return fail('Only workers can add files.', 403);
  if (!storageReady()) return fail('File uploads are not available yet.', 503);
  if (Number(request.headers.get('content-length')) > MAX_FILE_BYTES) return fail('That file is too big. The limit is 4 MB.', 413);
  const bytes = await readBody(request);
  if (!bytes) return fail('That file is too big. The limit is 4 MB.', 413);
  const params = new URL(request.url).searchParams;
  const result = await addFile(await getDb(), user.id, params.get('kind') ?? '', params.get('name') ?? '', bytes);
  return 'error' in result ? fail(result.error, 400) : Response.json(result);
}
