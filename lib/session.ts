import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { endSession, startSession, userForSession, type User } from './accounts.ts';
import { getDb } from './db.ts';

const COOKIE = 'wu_session';

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? userForSession(await getDb(), token) : null;
});

export async function signIn(userId: number) {
  const { token, expires } = await startSession(await getDb(), userId);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires,
  });
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await endSession(await getDb(), token);
  jar.delete(COOKIE);
}

export async function requireWorker() {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (user.role !== 'worker') redirect('/admin');
  return user;
}

export async function requireAdmin() {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect('/dashboard');
  return user;
}
