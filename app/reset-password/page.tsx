import type { Metadata } from 'next';
import Link from 'next/link';
import { resetPasswordAction } from '@/app/actions.ts';
import { ActionForm } from '@/components/form.tsx';
import { Field } from '@/components/ui.tsx';
import { isResetTokenValid } from '@/lib/accounts.ts';
import { getDb } from '@/lib/db.ts';
import { one } from '@/lib/site.ts';

export const metadata: Metadata = { title: 'Choose a new password', referrer: 'no-referrer', robots: 'noindex' };

export default async function ResetPassword({ searchParams }: PageProps<'/reset-password'>) {
  const token = one((await searchParams).token);
  if (!(await isResetTokenValid(await getDb(), token)))
    return (
      <div className="page-narrow">
        <h1>This link no longer works</h1>
        <p className="mt-3 mb-6 text-soft">Reset links last one hour and work once.</p>
        <Link className="btn" href="/forgot-password">Send a new link</Link>
      </div>
    );
  return (
    <div className="page-narrow">
      <h1 className="mb-8">Choose a new password</h1>
      <ActionForm action={resetPasswordAction} submit="Change password">
        <input type="hidden" name="token" value={token} />
        <Field label="New password" hint="At least 8 characters. You’ll be logged out on all devices." name="password" type="password" autoComplete="new-password" />
      </ActionForm>
    </div>
  );
}
