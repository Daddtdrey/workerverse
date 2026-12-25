import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { setupAction } from '@/app/actions.ts';
import { ActionForm } from '@/components/form.tsx';
import { Field } from '@/components/ui.tsx';
import { hasAdmin } from '@/lib/accounts.ts';
import { getDb } from '@/lib/db.ts';
import { setupCodeReady } from '@/lib/setup.ts';

export const metadata: Metadata = { title: 'Create the admin account', robots: 'noindex' };

/** Used once, to make the first admin on a new site. Gone as soon as an admin exists. */
export default async function Setup() {
  await connection();
  if (!setupCodeReady() || (await hasAdmin(await getDb()))) notFound();
  return (
    <div className="page-narrow">
      <h1>Create the admin account</h1>
      <p className="mt-3 mb-8 text-soft">This page works once. It disappears after you create the account.</p>
      <ActionForm action={setupAction} submit="Create admin account">
        <Field label="Setup code" hint="The SETUP_CODE from your Vercel settings." name="code" type="password" autoComplete="off" />
        <Field label="Full name" name="name" autoComplete="name" />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" hint="At least 8 characters." name="password" type="password" autoComplete="new-password" />
      </ActionForm>
    </div>
  );
}
