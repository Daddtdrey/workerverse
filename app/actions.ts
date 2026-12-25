'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { createFirstAdmin, createWorker, getProfile, logIn, requestPasswordReset, resetPassword, saveProfile, type Failure } from '@/lib/accounts.ts';
import { getDb } from '@/lib/db.ts';
import { flushAfterDecision, flushOutbox } from '@/lib/mailer.ts';
import { apply, saveOpportunity, setApplicationStatus, withdraw } from '@/lib/opportunities.ts';
import { requireAdmin, requireWorker, signIn, signOut } from '@/lib/session.ts';
import { isSetupCode } from '@/lib/setup.ts';

export type FormState = (Partial<Failure> & { ok?: string }) | null;

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
};

/** Only ever send people back to an opportunity page, never to an outside address. */
const returnTo = (form: FormData) => {
  const next = text(form, 'next');
  return /^\/opportunities\/\d+$/.test(next) ? next : null;
};

export async function signupAction(_: FormState, form: FormData): Promise<FormState> {
  const result = await createWorker(await getDb(), {
    name: text(form, 'name'),
    email: text(form, 'email'),
    password: text(form, 'password'),
    dob: text(form, 'dob'),
  });
  if ('error' in result) return result;
  await signIn(result.id);
  const next = returnTo(form);
  redirect(next ? `/profile?next=${next}` : '/profile');
}

export async function setupAction(_: FormState, form: FormData): Promise<FormState> {
  if (!isSetupCode(text(form, 'code'))) return { error: 'That setup code is not right. Copy SETUP_CODE from your Vercel settings.', field: 'code' };
  const result = await createFirstAdmin(await getDb(), {
    name: text(form, 'name'),
    email: text(form, 'email'),
    password: text(form, 'password'),
  });
  if ('error' in result) return result;
  await signIn(result.id);
  redirect('/admin');
}

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const result = await logIn(await getDb(), text(form, 'email'), text(form, 'password'));
  if ('error' in result) return result;
  await signIn(result.id);
  redirect(result.role === 'admin' ? '/admin' : (returnTo(form) ?? '/dashboard'));
}

export async function forgotPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const email = text(form, 'email').trim();
  if (!email.includes('@')) return { error: 'Enter the email address you joined with.', field: 'email' };
  // Done after the reply, so its speed does not reveal whether the account exists.
  after(async () => {
    await requestPasswordReset(await getDb(), email);
    await flushOutbox();
  });
  return { ok: 'If that email has an account, a reset link is on its way. Check your spam folder too.' };
}

export async function resetPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const result = await resetPassword(await getDb(), text(form, 'token'), text(form, 'password'));
  if ('error' in result) return result;
  after(flushOutbox);
  await signOut();
  redirect('/login?reset=1');
}

export async function logoutAction() {
  await signOut();
  redirect('/');
}

export async function profileAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireWorker();
  const isNew = !(await getProfile(await getDb(), user.id));
  const result = await saveProfile(await getDb(), user.id, {
    phone: text(form, 'phone'),
    area: text(form, 'area'),
    categories: form.getAll('categories').map(String),
    skills: text(form, 'skills'),
    bio: text(form, 'bio'),
    availability: text(form, 'availability'),
    expected_pay: text(form, 'expected_pay'),
    links: text(form, 'links'),
  });
  if ('error' in result) return result;
  const next = returnTo(form);
  if (next || isNew) redirect(next ?? '/opportunities');
  return { ok: 'Profile saved.' };
}

export async function applyAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireWorker();
  const result = await apply(await getDb(), user.id, Number(text(form, 'opportunity')), text(form, 'note'));
  if ('error' in result) return result;
  after(flushOutbox);
  redirect('/dashboard?applied=1');
}

export async function withdrawAction(form: FormData) {
  const user = await requireWorker();
  await withdraw(await getDb(), user.id, Number(text(form, 'application')));
  refresh();
}

export async function opportunityAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = text(form, 'id') ? Number(text(form, 'id')) : undefined;
  const result = await saveOpportunity(
    await getDb(),
    {
      title: text(form, 'title'),
      category: text(form, 'category'),
      job_type: text(form, 'job_type'),
      area: text(form, 'area'),
      pay: text(form, 'pay'),
      hours: text(form, 'hours'),
      description: text(form, 'description'),
      beginner_friendly: form.get('beginner_friendly') === 'on',
      status: text(form, 'status'),
      employer_note: text(form, 'employer_note'),
    },
    id,
  );
  if ('error' in result) return result;
  if (id === undefined) redirect(`/admin/opportunities/${result.id}`);
  refresh();
  return { ok: 'Changes saved.' };
}

export async function applicationStatusAction(form: FormData) {
  await requireAdmin();
  await setApplicationStatus(await getDb(), Number(text(form, 'application')), text(form, 'status'));
  after(flushAfterDecision);
  refresh();
}
