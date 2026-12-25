import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty, Field } from '@/components/ui.tsx';
import { listWorkers } from '@/lib/accounts.ts';
import { getDb } from '@/lib/db.ts';
import { requireAdmin } from '@/lib/session.ts';
import { formatDate, one } from '@/lib/site.ts';

export const metadata: Metadata = { title: 'Workers' };

export default async function Workers({ searchParams }: PageProps<'/admin/workers'>) {
  await requireAdmin();
  const q = one((await searchParams).q);
  const workers = await listWorkers(await getDb(), q);
  return (
    <div className="page">
      <h1>Workers</h1>
      <form className="mt-6 flex max-w-xl items-end gap-3">
        <div className="flex-1"><Field label="Search by name, skill or area" name="q" type="search" defaultValue={q} /></div>
        <button className="btn">Search</button>
      </form>
      <div className="mt-8">
        {workers.length ? (
          <ul className="rows">
            {workers.map((w) => (
              <li key={w.id} className="py-4">
                <Link className="text-lg font-semibold wrap-anywhere hover:text-royal hover:underline" href={`/admin/workers/${w.id}`}>{w.name}</Link>
                <p className="text-soft wrap-anywhere">{w.skills ? `${w.skills}. ${w.area}.` : 'Profile not finished.'} Joined {formatDate(w.created_at)}.</p>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title={q ? 'No workers match that search' : 'No workers have joined yet'}>
            <p>{q ? 'Try a different name, skill or area.' : 'People who sign up will be listed here.'}</p>
          </Empty>
        )}
      </div>
    </div>
  );
}
