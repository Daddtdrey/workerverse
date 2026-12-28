import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { applicationStatusAction } from '@/app/actions.ts';
import { OpportunityForm } from '@/components/opportunity-form.tsx';
import { Status } from '@/components/ui.tsx';
import { getDb } from '@/lib/db.ts';
import { applicantsFor, getOpportunityForAdmin } from '@/lib/opportunities.ts';
import { requireAdmin } from '@/lib/session.ts';
import { formatDate, toId } from '@/lib/site.ts';

/** Long enough to send a decision email after its undo window. */
export const maxDuration = 180;

export const metadata: Metadata = { title: 'Manage opportunity' };

const CHOICES = [['shortlisted', 'Shortlist'], ['accepted', 'Accept'], ['declined', 'Decline'], ['submitted', 'Undo decision']];

export default async function ManageOpportunity({ params }: PageProps<'/admin/opportunities/[id]'>) {
  await requireAdmin();
  const id = toId((await params).id);
  const item = id !== null && await getOpportunityForAdmin(await getDb(), id);
  if (!item) notFound();
  const applicants = await applicantsFor(await getDb(), item.id);
  return (
    <div className="page">
      <Link className="link" href="/admin">All opportunities</Link>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <h1 className="wrap-anywhere">{item.title}</h1>
        <Status value={item.status} />
      </div>

      <section className="mt-10">
        <h2>Applicants ({applicants.length})</h2>
        {!!applicants.length && <p className="mt-2 text-soft">Workers are emailed 2 minutes after you decide, so you have time to undo a mistake.</p>}
        {applicants.length ? (
          <ul className="rows mt-4">
            {applicants.map((a) => (
              <li key={a.id} className="py-6">
                <div className="flex flex-wrap items-center gap-3">
                  {a.photo_id && <img src={`/api/files/${a.photo_id}`} alt="" width={48} height={48} loading="lazy" className="size-12 rounded-full object-cover" />}
                  <h3 className="text-xl wrap-anywhere"><Link className="link" href={`/admin/workers/${a.user_id}`}>{a.name}</Link></h3>
                  <Status value={a.status} />
                </div>
                <p className="mt-1 text-soft wrap-anywhere">{a.skills}. {a.area}. Applied {formatDate(a.created_at)}. <a className="link" href={`tel:${a.phone.replace(/[^\d+]/g, '')}`}>{a.phone}</a>{a.cv_id && <>. <a className="link" href={`/api/files/${a.cv_id}`} aria-label={`Download CV: ${a.name}`}>Download CV</a></>}</p>
                <p className="mt-3 max-w-prose whitespace-pre-line wrap-anywhere">{a.note}</p>
                {a.status !== 'withdrawn' && (
                  <form action={applicationStatusAction} className="mt-4 flex flex-wrap gap-2">
                    <input type="hidden" name="application" value={a.id} />
                    {CHOICES.filter(([value]) => value !== a.status).map(([value, label]) => (
                      <button key={value} name="status" value={value} className="btn-quiet" aria-label={`${label}: ${a.name}`}>{label}</button>
                    ))}
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-soft">No one has applied yet.</p>
        )}
      </section>

      <section className="mt-14 max-w-xl">
        <h2 className="mb-6">Edit details</h2>
        <OpportunityForm item={item} />
      </section>
    </div>
  );
}
