import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Status } from '@/components/ui.tsx';
import { getWorker } from '@/lib/accounts.ts';
import { getDb } from '@/lib/db.ts';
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
  const applications = await applicationsByWorker(await getDb(), worker.id);
  return (
    <div className="page">
      <Link className="link" href="/admin/workers">All workers</Link>
      <h1 className="mt-4 wrap-anywhere">{worker.name}</h1>
      {!p && <p className="mt-3 text-soft">This worker hasn’t finished their profile.</p>}
      <dl className="mt-8 grid gap-x-8 gap-y-4 rounded-2xl border border-line bg-white p-5 sm:p-7 sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label}><dt className="text-sm text-soft">{label}</dt><dd className="font-semibold wrap-anywhere">{value}</dd></div>
        ))}
      </dl>
      {p?.bio && <><h2 className="mt-10">About</h2><p className="mt-3 max-w-prose whitespace-pre-line wrap-anywhere">{p.bio}</p></>}
      {!!p?.links.length && (
        <>
          <h2 className="mt-10">Work samples</h2>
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
