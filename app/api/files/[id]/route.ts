import { getDb } from '@/lib/db.ts';
import { contentType, findFileFor, removeFile } from '@/lib/files.ts';
import { currentUser } from '@/lib/session.ts';
import { load } from '@/lib/storage.ts';

type Context = RouteContext<'/api/files/[id]'>;
const missing = () => new Response('Not found', { status: 404 });

export async function GET(_: Request, { params }: Context) {
  const user = await currentUser();
  const file = user && (await findFileFor(await getDb(), user, (await params).id));
  const body = file && (await load(file.key));
  if (!body) return missing();
  const headers = new Headers({
    'Content-Type': contentType(file.kind),
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': file.kind === 'cv' ? 'private, no-store' : 'private, max-age=3600',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  // CVs always download, so a stranger's document never runs inside the site.
  if (file.kind === 'cv') headers.set('Content-Disposition', `attachment; filename="CV.pdf"; filename*=UTF-8''${encodeURIComponent(`${file.owner} CV.pdf`).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`);
  return new Response(body, { headers });
}

export async function DELETE(_: Request, { params }: Context) {
  const user = await currentUser();
  if (!user) return missing();
  return (await removeFile(await getDb(), user.id, (await params).id)) ? new Response(null, { status: 204 }) : missing();
}
