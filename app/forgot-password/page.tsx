import type { Metadata } from 'next';
import Link from 'next/link';
import { forgotPasswordAction } from '@/app/actions.ts';
import { ActionForm } from '@/components/form.tsx';
import { Field } from '@/components/ui.tsx';

export const metadata: Metadata = { title: 'Reset your password' };

export default function ForgotPassword() {
  return (
    <div className="page-narrow">
      <h1>Reset your password</h1>
      <p className="mt-3 mb-8 text-soft">Enter the email you joined with. We’ll send you a link to choose a new password.</p>
      <ActionForm action={forgotPasswordAction} submit="Send reset link" busy="Sending…">
        <Field label="Email" name="email" type="email" autoComplete="email" />
      </ActionForm>
      <p className="mt-8"><Link className="link" href="/login">Back to log in</Link></p>
    </div>
  );
}
