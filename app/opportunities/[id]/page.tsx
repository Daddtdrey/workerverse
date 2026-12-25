import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { applyAction } from '@/app/actions.ts';
import { ActionForm } from '@/components/form.tsx';
import { Status, TextArea } from '@/components/ui.tsx';
import { getProfile } from '@/lib/accounts.ts';
import { getDb } from '@/lib/db.ts';
import { applicationFor, getPublicOpportunity } from '@/lib/opportunities.ts';
import { currentUser } from '@/lib/session.ts';
import { formatDate, toId } from '@/lib/site.ts';

type Props = PageProps<'/opportunities/[id]'>;

async function load(params: Props['params']) {
  const id = toId((await params).id);
  return (id !== null && (await getPublicOpportunity(await getDb(), id))) || notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load(params)).title };
}

export default async function OpportunityPage({ params }: Props) {
  const item = await load(params);
  const facts = [['Pay', item.pay], ['Hours', item.hours], ['Area', item.area], ['Job type', item.job_type], ['Talent', item.category], ['Posted', formatDate(item.created_at)]];
  return (
    <div className="page">
      <Link href="/opportunities" className="link">All open work</Link>
      <h1 className="mt-4 wrap-anywhere">{item.title}</h1>
      {!!item.beginner_friendly && <p className="mt-2 font-semibold text-good">Open to beginners</p>}
      <div className="mt-8 grid gap-10 md:grid-cols-[1fr_18rem]">
        <dl className="grid h-fit grid-cols-2 gap-x-6 gap-y-4 rounded-2xl border border-line bg-white p-5 sm:p-7 md:order-2 md:grid-cols-1">
          {facts.map(([label, value]) => (
            <div key={label}><dt className="text-sm text-soft">{label}</dt><dd className="font-semibold wrap-anywhere">{value}</dd></div>
          ))}
        </dl>
        <div className="min-w-0">
          <h2>About the work</h2>
          <p className="mt-3 max-w-prose whitespace-pre-line wrap-anywhere">{item.description}</p>
          <section className="mt-10">
            <h2 className="mb-4">Apply</h2>
            <Apply id={item.id} open={item.status === 'open'} />
          </section>
        </div>
      </div>
    </div>
  );
}

async function Apply({ id, open }: { id: number; open: boolean }) {
  const user = await currentUser();
  const existing = user && await applicationFor(await getDb(), user.id, id);
  if (existing && existing.status !== 'withdrawn')
    return <p>You applied for this. <Status value={existing.status} /> <Link className="link" href="/dashboard">See my applications</Link></p>;
  if (!open) return <p>This opportunity is closed. <Link className="link" href="/opportunities">See open work</Link></p>;
  if (!user)
    return (
      <div className="flex flex-wrap items-center gap-4">
        <Link className="btn" href={`/signup?next=/opportunities/${id}`}>Join to apply</Link>
        <Link className="link" href={`/login?next=/opportunities/${id}`}>I already have an account</Link>
      </div>
    );
  if (user.role === 'admin') return <Link className="link" href={`/admin/opportunities/${id}`}>Manage this opportunity</Link>;
  if (!(await getProfile(await getDb(), user.id)))
    return (
      <>
        <p className="mb-4">Finish your profile first, so we know what you can do and how to reach you.</p>
        <Link className="btn" href={`/profile?next=/opportunities/${id}`}>Finish my profile</Link>
      </>
    );
  return (
    <ActionForm action={applyAction} submit="Send application">
      <input type="hidden" name="opportunity" value={id} />
      <TextArea label="Why are you a good fit?" hint="A few sentences is enough. We’ll see your profile too." name="note" maxLength={1000} />
    </ActionForm>
  );
}
