import type { Metadata } from 'next';
import Link from 'next/link';
import { Empty, Status } from '@/components/ui.tsx';
import { getDb } from '@/lib/db.ts';
import { listForAdmin } from '@/lib/opportunities.ts';
import { requireAdmin } from '@/lib/session.ts';

export const metadata: Metadata = { title: 'Opportunities' };

export default async function Admin() {
  await requireAdmin();
  const items = await listForAdmin(await getDb());
  return (
    <div className="page">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1>Opportunities</h1>
        <Link className="btn" href="/admin/opportunities/new">Post an opportunity</Link>
      </div>
      <div className="mt-8">
        {items.length ? (
          <ul className="rows">
            {items.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
                <div className="min-w-0">
                  <Link className="text-lg font-semibold wrap-anywhere hover:text-royal hover:underline" href={`/admin/opportunities/${o.id}`}>{o.title}</Link>
                  <p className="text-soft wrap-anywhere">{o.area}</p>
                </div>
                <div className="flex items-center gap-5">
                  <p>
                    {o.applicants} {o.applicants === 1 ? 'applicant' : 'applicants'}
                    {o.waiting > 0 && <strong className="text-royal">, {o.waiting} to review</strong>}
                  </p>
                  <Status value={o.status} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="Post your first opportunity">
            <p>When an employer contacts you, add the work here. Workers can apply as soon as it’s open.</p>
          </Empty>
        )}
      </div>
    </div>
  );
}
