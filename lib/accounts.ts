import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { Db } from './db.ts';
import { emailPasswordChanged, emailResetLink } from './emails.ts';
import { AVAILABILITY, CATEGORIES, MIN_AGE, TIME_ZONE } from './options.ts';

export type Failure = { error: string; field?: string };
export type User = { id: number; role: 'worker' | 'admin'; name: string; email: string };
export type Profile = {
  phone: string;
  area: string;
  categories: string[];
  skills: string;
  bio: string;
  availability: string;
  expected_pay: string;
  links: string[];
};

export const SESSION_DAYS = 30;
const FAILURE_WINDOW = 15 * 60_000;
const MAX_FAILURES = 8;

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt)).toString('hex')}`;
}

async function verifyPassword(password: string, stored: string) {
  const [salt, key] = stored.split(':');
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'hex')), Buffer.from(key, 'hex'));
}

/** True when someone born on `dob` (YYYY-MM-DD) has had their 18th birthday by `today`. */
export function isOldEnough(dob: string, today = new Date()) {
  const birthday = `${Number(dob.slice(0, 4)) + MIN_AGE}${dob.slice(4)}`;
  return birthday <= today.toLocaleDateString('sv-SE', { timeZone: TIME_ZONE }); // sv-SE gives YYYY-MM-DD
}

function isRealDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) && date.getUTCFullYear() >= 1900;
}

/** Accepts 0803 123 4567 or +234 803 123 4567 and returns the second form, or null. */
export function nigerianMobile(input: string) {
  const match = /^(?:\+?234|0)0?([789][01]\d)(\d{3})(\d{4})$/.exec(input.replace(/[\s()-]/g, ''));
  return match && `+234 ${match[1]} ${match[2]} ${match[3]}`;
}

const badPassword = (password: string): Failure | null =>
  password.length < 8 || password.length > 200
    ? { error: 'Use a password of at least 8 characters.', field: 'password' }
    : null;

const cleanEmail = (email: string) => email.trim().toLowerCase();

function checkCredentials(name: string, email: string, password: string): Failure | null {
  if (!name || name.length > 100) return { error: 'Enter your full name.', field: 'name' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200)
    return { error: 'Enter a valid email address, like name@example.com.', field: 'email' };
  return badPassword(password);
}

async function insertUser(
  db: Db,
  user: { role: 'worker' | 'admin'; name: string; email: string; password: string; dob: string | null },
): Promise<Failure | { id: number }> {
  const hash = await hashPassword(user.password);
  const row = await db
    .prepare(
      `INSERT INTO users (role, name, email, password_hash, date_of_birth, created_at)
       VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (email) DO NOTHING RETURNING id`,
    )
    .get(user.role, user.name, user.email, hash, user.dob, new Date().toISOString());
  if (!row) return { error: 'That email already has an account. Log in instead.', field: 'email' };
  return { id: Number(row.id) };
}

export async function createWorker(
  db: Db,
  input: { name: string; email: string; password: string; dob: string },
): Promise<Failure | { id: number }> {
  const name = input.name.trim();
  const email = cleanEmail(input.email);
  const problem = checkCredentials(name, email, input.password);
  if (problem) return problem;
  if (!isRealDate(input.dob)) return { error: 'Enter your date of birth.', field: 'dob' };
  if (!isOldEnough(input.dob))
    return { error: `You need to be ${MIN_AGE} or older to join Workers Universe.`, field: 'dob' };
  return insertUser(db, { role: 'worker', name, email, password: input.password, dob: input.dob });
}

export async function createAdmin(db: Db, input: { name: string; email: string; password: string }) {
  const name = input.name.trim();
  const email = cleanEmail(input.email);
  return (
    checkCredentials(name, email, input.password) ??
    insertUser(db, { role: 'admin', name, email, password: input.password, dob: null })
  );
}

/** Makes the first admin from the /setup page. Refused once any admin exists. */
export function createFirstAdmin(db: Db, input: { name: string; email: string; password: string }) {
  return db.transaction(async (tx) =>
    (await hasAdmin(tx)) ? { error: 'An admin account already exists. Log in instead.' } : createAdmin(tx, input),
  );
}

export const hasAdmin = async (db: Db) => !!(await db.prepare("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1").get());

// Compared against when the email is unknown, so both cases take the same time.
let decoy: Promise<string> | undefined;

export async function logIn(db: Db, rawEmail: string, password: string): Promise<Failure | User> {
  const email = cleanEmail(rawEmail).slice(0, 200);
  const now = Date.now();
  await db.prepare('DELETE FROM login_failures WHERE at < ?').run(now - FAILURE_WINDOW);
  // Counted before the slow check, and in one step, so parallel guesses cannot slip past the limit.
  const { changes } = await db
    .prepare('INSERT INTO login_failures (email, at) SELECT ?, ? WHERE (SELECT count(*) FROM login_failures WHERE email = ?) < ?')
    .run(email, now, email, MAX_FAILURES);
  if (!changes) return { error: 'Too many attempts. Wait 15 minutes, then try again.' };

  const row = await db.prepare('SELECT id, role, name, email, password_hash FROM users WHERE email = ?').get(email);
  const stored = row ? String(row.password_hash) : await (decoy ??= hashPassword('decoy'));
  const matches = password.length <= 200 && (await verifyPassword(password, stored));
  if (!row || !matches) return { error: 'That email and password do not match. Check both and try again.' };

  await db.prepare('DELETE FROM login_failures WHERE email = ?').run(email);
  return { id: Number(row.id), role: row.role as User['role'], name: String(row.name), email };
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function startSession(db: Db, userId: number) {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  await db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
    hashToken(token),
    userId,
    expires.getTime(),
  );
  return { token, expires };
}

export async function endSession(db: Db, token: string) {
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
}

export async function userForSession(db: Db, token: string): Promise<User | null> {
  const row = await db
    .prepare(
      `SELECT u.id, u.role, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(hashToken(token), Date.now());
  return row ? ({ ...row } as User) : null;
}

const RESET_LIFETIME = 3_600_000;
const MAX_RESETS_PER_HOUR = 3;

/** Emails a reset link if the account exists. Says nothing either way, so nobody can probe who has joined. */
export async function requestPasswordReset(db: Db, rawEmail: string) {
  const now = Date.now();
  await db.prepare('DELETE FROM password_resets WHERE expires_at < ?').run(now);
  const user = await db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(cleanEmail(rawEmail));
  if (!user) return;
  const token = randomBytes(32).toString('base64url');
  await db.transaction(async (tx) => {
    const { changes } = await tx
      .prepare('INSERT INTO password_resets (token_hash, user_id, expires_at) SELECT ?, ?, ? WHERE (SELECT count(*) FROM password_resets WHERE user_id = ?) < ?')
      .run(hashToken(token), user.id, now + RESET_LIFETIME, user.id, MAX_RESETS_PER_HOUR);
    if (changes) await emailResetLink(tx, { name: String(user.name), email: String(user.email) }, token);
  });
}

const EXPIRED: Failure = { error: 'This link has expired or was already used. Ask for a new one.' };

export async function isResetTokenValid(db: Db, token: string) {
  return !!(await db.prepare('SELECT 1 FROM password_resets WHERE token_hash = ? AND expires_at > ?').get(hashToken(token), Date.now()));
}

/** Sets the new password, uses up every reset link, and logs the account out everywhere. */
export async function resetPassword(db: Db, token: string, password: string): Promise<Failure | { ok: true }> {
  const problem = badPassword(password);
  if (problem) return problem;
  if (!(await isResetTokenValid(db, token))) return EXPIRED;
  const hash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const row = await tx
      .prepare('DELETE FROM password_resets WHERE token_hash = ? AND expires_at > ? RETURNING user_id')
      .get(hashToken(token), Date.now());
    if (!row) return EXPIRED;
    const user = (await tx.prepare('UPDATE users SET password_hash = ? WHERE id = ? RETURNING name, email').get(hash, row.user_id))!;
    await tx.prepare('DELETE FROM password_resets WHERE user_id = ?').run(row.user_id);
    await tx.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
    await tx.prepare('DELETE FROM login_failures WHERE email = ?').run(user.email);
    await emailPasswordChanged(tx, { name: String(user.name), email: String(user.email) });
    return { ok: true };
  });
}

export async function saveProfile(
  db: Db,
  userId: number,
  input: Omit<Profile, 'links'> & { links: string },
): Promise<Failure | { ok: true }> {
  const phone = nigerianMobile(input.phone);
  const area = input.area.trim();
  const skills = input.skills.trim();
  const bio = input.bio.trim();
  const pay = input.expected_pay.trim();
  const links = input.links.split(/\s+/).filter(Boolean);

  if (!phone) return { error: 'Enter a Nigerian mobile number, like 0803 123 4567.', field: 'phone' };
  if (!area || area.length > 100) return { error: 'Enter the town or area you can work in.', field: 'area' };
  const known: readonly string[] = CATEGORIES;
  if (!input.categories.length || input.categories.some((c) => !known.includes(c)))
    return { error: 'Choose at least one type of talent.', field: 'categories' };
  if (!skills || skills.length > 300) return { error: 'List what you can do, in up to 300 characters.', field: 'skills' };
  if (bio.length > 1000) return { error: 'Keep the section about you under 1,000 characters.', field: 'bio' };
  if (!(AVAILABILITY as readonly string[]).includes(input.availability))
    return { error: 'Choose when you can work.', field: 'availability' };
  if (pay.length > 100) return { error: 'Keep expected pay under 100 characters.', field: 'expected_pay' };
  const badLink = links.find((l) => !/^https?:$/.test(URL.parse(l)?.protocol ?? '') || l.length > 500);
  if (links.length > 5 || badLink)
    return { error: 'Add up to 5 full links, each starting with https://', field: 'links' };

  await db.prepare(
    `INSERT INTO profiles (user_id, phone, area, categories, skills, bio, availability, expected_pay, links, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id) DO UPDATE SET phone = excluded.phone, area = excluded.area, categories = excluded.categories,
       skills = excluded.skills, bio = excluded.bio, availability = excluded.availability,
       expected_pay = excluded.expected_pay, links = excluded.links, updated_at = excluded.updated_at`,
  ).run(
    userId, phone, area, JSON.stringify([...new Set(input.categories)]), skills, bio,
    input.availability, pay, JSON.stringify(links), new Date().toISOString(),
  );
  return { ok: true };
}

export async function getProfile(db: Db, userId: number): Promise<Profile | null> {
  const row = await db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(userId);
  if (!row) return null;
  return {
    phone: String(row.phone),
    area: String(row.area),
    categories: JSON.parse(String(row.categories)),
    skills: String(row.skills),
    bio: String(row.bio),
    availability: String(row.availability),
    expected_pay: String(row.expected_pay),
    links: JSON.parse(String(row.links)),
  };
}

export type WorkerRow = { id: number; name: string; email: string; created_at: string; area: string | null; skills: string | null };

export async function listWorkers(db: Db, search = ''): Promise<WorkerRow[]> {
  const rows = await db
    .prepare(
      `SELECT u.id, u.name, u.email, u.created_at, p.area, p.skills
       FROM users u LEFT JOIN profiles p ON p.user_id = u.id
       WHERE u.role = 'worker'
         AND instr(lower(u.name || ' ' || u.email || ' ' || coalesce(p.area, '') || ' ' || coalesce(p.skills, '') || ' ' || coalesce(p.categories, '')), lower(?)) > 0
       ORDER BY u.id DESC LIMIT 200`,
    )
    .all(search.trim());
  return rows as WorkerRow[];
}

export async function getWorker(db: Db, id: number) {
  const row = await db.prepare("SELECT id, name, email, created_at FROM users WHERE id = ? AND role = 'worker'").get(id);
  return row
    ? { id, name: String(row.name), email: String(row.email), created_at: String(row.created_at), profile: await getProfile(db, id) }
    : null;
}
