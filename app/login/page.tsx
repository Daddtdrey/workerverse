import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { loginAction } from '@/app/actions.ts';
import { ActionForm } from '@/components/form.tsx';
import { Field } from '@/components/ui.tsx';
import { currentUser } from '@/lib/session.ts';
import { one } from '@/lib/site.ts';

export const metadata: Metadata = { title: 'Log in' };

export default async function Login({ searchParams }: PageProps<'/login'>) {
  const user = await currentUser();
  if (user) redirect(user.role === 'admin' ? '/admin' : '/dashboard');
  const query = await searchParams;
  const next = one(query.next);
  return (
    <div className="page-narrow">
      <h1 className="mb-8">Log in</h1>
      {query.reset && <p role="status" className="mb-6 rounded-lg bg-[#e6f4ec] px-4 py-3 font-semibold text-good">Password changed. Log in with your new password.</p>}
      <ActionForm action={loginAction} submit="Log in">
        <input type="hidden" name="next" value={next} />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      </ActionForm>
      <p className="mt-8"><Link className="link" href="/forgot-password">Forgot your password?</Link></p>
      <p className="mt-4">New here? <Link className="link" href={next ? `/signup?next=${encodeURIComponent(next)}` : '/signup'}>Join as a worker</Link></p>
    </div>
  );
}
