import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { setupAction } from '@/app/actions.ts';
import { ActionForm } from '@/components/form.tsx';
import { Field } from '@/components/ui.tsx';
import { hasAdmin } from '@/lib/accounts.ts';
import { getDb } from '@/lib/db.ts';
import { setupCodeReady } from '@/lib/setup.ts';

export const metadata: Metadata = { title: 'Create the admin account', robots: 'noindex' };

/** Used once, to make the first admin on a new site. Switched off as soon as an admin exists. */
export default async function Setup() {
  await connection();
  if (await hasAdmin(await getDb()))
    return (
      <div className="page-narrow">
        <h1>Setup is finished</h1>
        <p className="mt-3 mb-6 text-soft">This site already has an admin account, so this page is switched off.</p>
        <Link className="btn" href="/login">Log in</Link>
      </div>
    );
  if (!setupCodeReady())
    return (
      <div className="page-narrow">
        <h1>Add a setup code first</h1>
        <p className="mt-3 text-soft">In your hosting settings, add an environment variable named SETUP_CODE with at least 16 characters. Then redeploy and come back to this page.</p>
      </div>
    );
  return (
    <div className="page-narrow">
      <h1>Create the admin account</h1>
      <p className="mt-3 mb-8 text-soft">This page works once. It switches off after you create the account.</p>
      <ActionForm action={setupAction} submit="Create admin account">
        <Field label="Setup code" hint="The SETUP_CODE from your Vercel settings." name="code" type="password" autoComplete="off" />
        <Field label="Full name" name="name" autoComplete="name" />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" hint="At least 8 characters." name="password" type="password" autoComplete="new-password" />
      </ActionForm>
    </div>
  );
}
