import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { signupAction } from '@/app/actions.ts';
import { ActionForm } from '@/components/form.tsx';
import { Field } from '@/components/ui.tsx';
import { currentUser } from '@/lib/session.ts';
import { one } from '@/lib/site.ts';

export const metadata: Metadata = { title: 'Join as a worker' };

export default async function Signup({ searchParams }: PageProps<'/signup'>) {
  if (await currentUser()) redirect('/dashboard');
  const next = one((await searchParams).next);
  return (
    <div className="page-narrow">
      <h1>Join as a worker</h1>
      <p className="mt-3 mb-8 text-soft">It’s free. Next, you’ll add your talents.</p>
      <ActionForm action={signupAction} submit="Create account">
        <input type="hidden" name="next" value={next} />
        <Field label="Full name" name="name" autoComplete="name" />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Date of birth" hint="You need to be 18 or older." name="dob" type="date" autoComplete="bday" />
        <Field label="Password" hint="At least 8 characters." name="password" type="password" autoComplete="new-password" />
      </ActionForm>
      <p className="mt-8">Already joined? <Link className="link" href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'}>Log in</Link></p>
    </div>
  );
}
