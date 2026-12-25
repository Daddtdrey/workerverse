import type { Metadata } from 'next';
import Link from 'next/link';
import { withdrawAction } from '@/app/actions.ts';
import { Empty, Status } from '@/components/ui.tsx';
import { getProfile } from '@/lib/accounts.ts';
import { getDb } from '@/lib/db.ts';
import { applicationsByWorker } from '@/lib/opportunities.ts';
import { requireWorker } from '@/lib/session.ts';
import { formatDate } from '@/lib/site.ts';

export const metadata: Metadata = { title: 'My applications' };

export default async function Dashboard({ searchParams }: PageProps<'/dashboard'>) {
  const user = await requireWorker();
  const applications = await applicationsByWorker(await getDb(), user.id);
  return (
    <div className="page">
      <h1>My applications</h1>
      {(await searchParams).applied && (
        <p role="status" className="mt-6 rounded-lg bg-[#e6f4ec] px-4 py-3 font-semibold text-good">Application sent. We’ll contact you if you’re chosen.</p>
      )}
      {!(await getProfile(await getDb(), user.id)) && (
        <p className="mt-6 rounded-lg bg-[#fff1c9] px-4 py-3">You need a profile before you can apply. <Link className="link" href="/profile">Finish my profile</Link></p>
      )}
      <div className="mt-8">
        {applications.length ? (
          <ul className="rows">
            {applications.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
                <div className="min-w-0">
                  <h2 className="text-xl wrap-anywhere"><Link className="hover:text-royal hover:underline" href={`/opportunities/${a.opportunity_id}`}>{a.title}</Link></h2>
                  <p className="mt-1 text-soft wrap-anywhere">{a.area}, {a.pay}. Applied {formatDate(a.created_at)}.</p>
                  {a.status === 'accepted' && <p className="mt-1 font-semibold">You’ve been chosen. We’ll contact you by phone or email to arrange the work.</p>}
                </div>
                <div className="flex items-center gap-4">
                  <Status value={a.status} />
                  {(a.status === 'submitted' || a.status === 'shortlisted') && (
                    <form action={withdrawAction}>
                      <input type="hidden" name="application" value={a.id} />
                      <button className="btn-quiet" aria-label={`Withdraw application for ${a.title}`}>Withdraw</button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="You haven’t applied for anything yet">
            <p>Applications you send will show here with their status.</p>
            <Link className="btn mt-5" href="/opportunities">Find work</Link>
          </Empty>
        )}
      </div>
    </div>
  );
}
