import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Status } from '@/components/ui.tsx';
import { getWorker } from '@/lib/accounts.ts';
import { getDb } from '@/lib/db.ts';
import { listFiles } from '@/lib/files.ts';
import { applicationsByWorker } from '@/lib/opportunities.ts';
import { requireAdmin } from '@/lib/session.ts';
import { formatDate, toId } from '@/lib/site.ts';

export const metadata: Metadata = { title: 'Worker profile' };

export default async function WorkerPage({ params }: PageProps<'/admin/workers/[id]'>) {
  await requireAdmin();
  const id = toId((await params).id);
  const worker = id !== null && await getWorker(await getDb(), id);
  if (!worker) notFound();
  const p = worker.profile;
  const facts = [
    ['Email', worker.email], ['Phone', p?.phone], ['Area', p?.area], ['Talents', p?.categories.join(', ')], ['Skills', p?.skills],
    ['Available', p?.availability], ['Expected pay', p?.expected_pay], ['Joined', formatDate(worker.created_at)],
  ].filter(([, value]) => value);
  const db = await getDb();
  const [applications, files] = await Promise.all([applicationsByWorker(db, worker.id), listFiles(db, worker.id)]);
  const photo = files.find((f) => f.kind === 'photo');
  const cv = files.find((f) => f.kind === 'cv');
  const work = files.filter((f) => f.kind === 'work');
  return (
    <div className="page">
      <Link className="link" href="/admin/workers">All workers</Link>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        {photo && <img src={`/api/files/${photo.id}`} alt={`Photo of ${worker.name}`} width={96} height={96} className="size-24 rounded-full object-cover" />}
        <h1 className="min-w-0 wrap-anywhere">{worker.name}</h1>
      </div>
      {cv && <a className="btn mt-6" href={`/api/files/${cv.id}`}>Download CV</a>}
      {!p && <p className="mt-3 text-soft">This worker hasn’t finished their profile.</p>}
      <dl className="mt-8 grid gap-x-8 gap-y-4 rounded-2xl border border-line bg-white p-5 sm:p-7 sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label}><dt className="text-sm text-soft">{label}</dt><dd className="font-semibold wrap-anywhere">{value}</dd></div>
        ))}
      </dl>
      {p?.bio && <><h2 className="mt-10">About</h2><p className="mt-3 max-w-prose whitespace-pre-line wrap-anywhere">{p.bio}</p></>}
      {!!work.length && (
        <>
          <h2 className="mt-10">Photos of their work</h2>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {work.map((f, i) => (
              <li key={f.id}><a href={`/api/files/${f.id}`} target="_blank"><img src={`/api/files/${f.id}`} alt={`Work by ${worker.name}, photo ${i + 1}`} loading="lazy" className="aspect-square w-full rounded-lg object-cover" /></a></li>
            ))}
          </ul>
        </>
      )}
      {!!p?.links.length && (
        <>
          <h2 className="mt-10">Links to their work</h2>
          <ul className="mt-3 space-y-2">
            {p.links.map((l) => <li key={l}><a className="link break-all" href={l} target="_blank" rel="noopener noreferrer nofollow">{l}</a></li>)}
          </ul>
        </>
      )}
      <h2 className="mt-10">Applications</h2>
      {applications.length ? (
        <ul className="rows mt-4">
          {applications.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <Link className="link wrap-anywhere" href={`/admin/opportunities/${a.opportunity_id}`}>{a.title}</Link><Status value={a.status} />
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-soft">No applications yet.</p>}
    </div>
  );
}
