import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as acc from '../lib/accounts.ts';
import { openFile, openRemote, type Db } from '../lib/db.ts';
import { DECISION_DELAY, sendDue, type OutgoingEmail } from '../lib/emails.ts';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as files from '../lib/files.ts';
import * as opp from '../lib/opportunities.ts';
import { isSetupCode } from '../lib/setup.ts';
import { load } from '../lib/storage.ts';

process.env.FILES_PATH = mkdtempSync(path.join(tmpdir(), 'wu-files-'));

const person = { name: 'Ada Test', email: 'Ada@Example.com ', password: 'long-enough', dob: '2000-02-01' };
const profile = {
  phone: '0803 123 4567', area: 'North side', categories: ['Trades'], skills: 'Tailoring', bio: '',
  availability: 'Weekends', expected_pay: '', links: 'https://example.com/work',
};
const job = {
  title: 'Sew uniforms', category: 'Trades', job_type: 'Short gig', area: 'North side', pay: '100', hours: '2 days',
  description: 'Sew 10 uniforms', beginner_friendly: true, status: 'open', employer_note: 'SECRET employer phone',
};
// Set TEST_DATABASE_URL to an EMPTY libSQL server to run the same tests against the online kind of database.
const remote = process.env.TEST_DATABASE_URL;
async function freshDb(): Promise<Db> {
  if (!remote) return openFile(':memory:');
  const db = await openRemote(remote);
  for (const table of ['uploads', 'files', 'outbox', 'applications', 'opportunities', 'password_resets', 'login_failures', 'sessions', 'profiles', 'users'])
    await db.exec(`DELETE FROM ${table}`);
  return db;
}

const idOf = (r: object) => {
  assert.ok('id' in r, JSON.stringify(r));
  return r.id as number;
};

test('age limit falls on the 18th birthday', () => {
  assert.equal(acc.isOldEnough('2008-06-15', new Date('2026-06-14T22:59:00Z')), false);
  assert.equal(acc.isOldEnough('2008-06-15', new Date('2026-06-14T23:01:00Z')), true);
});

test('sign-up rejects minors, bad dates and duplicate emails', async () => {
  const db = await freshDb();
  const young = `${new Date().getFullYear() - 10}-01-01`;
  assert.equal((await acc.createWorker(db, { ...person, dob: young }) as acc.Failure).field, 'dob');
  assert.equal((await acc.createWorker(db, { ...person, dob: '2000-02-31' }) as acc.Failure).field, 'dob');
  assert.equal((await acc.createWorker(db, { ...person, password: 'short' }) as acc.Failure).field, 'password');
  idOf(await acc.createWorker(db, person));
  assert.equal((await acc.createWorker(db, { ...person, email: 'ada@example.com' }) as acc.Failure).field, 'email');
});

test('login, sessions and lockout', async () => {
  const db = await freshDb();
  const id = idOf(await acc.createWorker(db, person));
  assert.equal(idOf(await acc.logIn(db, 'ADA@example.com', person.password)), id);
  const { token } = await acc.startSession(db, id);
  assert.equal((await acc.userForSession(db, token))?.role, 'worker');
  assert.equal(await acc.userForSession(db, 'nope'), null);
  await acc.endSession(db, token);
  assert.equal(await acc.userForSession(db, token), null);
  await Promise.all(Array.from({ length: 12 }, () => acc.logIn(db, person.email, 'wrong-password')));
  assert.match((await acc.logIn(db, person.email, person.password) as acc.Failure).error, /Too many/);
});

test('profile validation refuses unsafe links and unknown talents', async () => {
  const db = await freshDb();
  const id = idOf(await acc.createWorker(db, person));
  assert.ok('error' in await acc.saveProfile(db, id, { ...profile, links: 'javascript:alert(1)' }));
  assert.ok('error' in await acc.saveProfile(db, id, { ...profile, categories: ['Hacking'] }));
  assert.deepEqual(await acc.saveProfile(db, id, profile), { ok: true });
  assert.deepEqual((await acc.getProfile(db, id))?.links, ['https://example.com/work']);
  assert.equal((await acc.listWorkers(db, 'tailor')).length, 1);
});

test('employer note stays private and drafts stay hidden', async () => {
  const db = await freshDb();
  const open = idOf(await opp.saveOpportunity(db, job));
  const draft = idOf(await opp.saveOpportunity(db, { ...job, status: 'draft' }));
  assert.deepEqual((await opp.listOpen(db)).map((o) => o.id), [open]);
  assert.equal(await opp.getPublicOpportunity(db, draft), null);
  assert.doesNotMatch(JSON.stringify([await opp.listOpen(db), await opp.getPublicOpportunity(db, open)]), /SECRET/);
  assert.equal((await opp.getOpportunityForAdmin(db, open))?.employer_note, job.employer_note);
  assert.equal((await opp.listOpen(db, { q: 'UNIFORMS', category: 'Trades', type: 'Short gig', area: 'north' })).length, 1);
  assert.equal((await opp.listOpen(db, { q: '%' })).length, 0);
  assert.ok('error' in await opp.saveOpportunity(db, { ...job, pay: ' ' }));
});

test('application lifecycle', async () => {
  const db = await freshDb();
  const worker = idOf(await acc.createWorker(db, person));
  const other = idOf(await acc.createWorker(db, { ...person, email: 'b@example.com' }));
  const id = idOf(await opp.saveOpportunity(db, job));
  assert.match(((await opp.apply(db, worker, id, 'hi')) as acc.Failure).error, /profile/);
  await acc.saveProfile(db, worker, profile);
  assert.deepEqual(await opp.apply(db, worker, id, 'hi'), { ok: true });
  assert.match(((await opp.apply(db, worker, id, 'hi')) as acc.Failure).error, /already/);
  const app = (await opp.applicationFor(db, worker, id))!;
  assert.equal(await opp.withdraw(db, other, app.id), false);
  assert.equal(await opp.withdraw(db, worker, app.id), true);
  assert.equal(await opp.setApplicationStatus(db, app.id, 'accepted'), false);
  assert.deepEqual(await opp.apply(db, worker, id, 'again'), { ok: true });
  assert.equal(await opp.setApplicationStatus(db, app.id, 'withdrawn'), false);
  assert.equal(await opp.setApplicationStatus(db, app.id, 'accepted'), true);
  assert.equal(await opp.withdraw(db, worker, app.id), false);
  assert.equal((await opp.applicantsFor(db, id))[0].phone, '+234 803 123 4567');
  assert.equal((await opp.listForAdmin(db))[0].applicants, 1);
  await opp.saveOpportunity(db, { ...job, status: 'closed' }, id);
  await acc.saveProfile(db, other, profile);
  assert.match(((await opp.apply(db, other, id, 'hi')) as acc.Failure).error, /closed/);
});

test('Nigerian mobile numbers', () => {
  for (const good of ['08031234567', '+234 803 123 4567', '2348031234567', '+234 (0)803-123-4567'])
    assert.equal(acc.nigerianMobile(good), '+234 803 123 4567', good);
  for (const bad of ['', '12345', '+1 555 010 0100', '0803123456', '05031234567']) assert.equal(acc.nigerianMobile(bad), null, bad);
});

async function drain(db: Db, later = 0) {
  const sent: OutgoingEmail[] = [];
  await sendDue(db, async (e) => sent.push(e), Date.now() + later);
  return sent;
}

test('password reset: single use, expiry, logout everywhere, limits', async () => {
  const db = await freshDb();
  const id = idOf(await acc.createWorker(db, person));
  const session = (await acc.startSession(db, id)).token;
  await acc.requestPasswordReset(db, 'nobody@example.com');
  assert.equal((await drain(db)).length, 0);
  for (let i = 0; i < 5; i++) await acc.requestPasswordReset(db, ' ADA@example.com');
  const mails = await drain(db);
  assert.equal(mails.length, 3);
  const [first, second] = mails.map((m) => /token=([\w-]+)/.exec(m.text)![1]);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM password_resets WHERE token_hash = ?').get(first))?.n, 0, 'token is stored hashed');
  assert.equal((await acc.resetPassword(db, first, 'short') as acc.Failure).field, 'password');
  const both = await Promise.all([await acc.resetPassword(db, first, 'brand-new-pass'), await acc.resetPassword(db, first, 'other-new-pass')]);
  assert.equal(both.filter((r) => 'ok' in r).length, 1, 'only one parallel use wins');
  assert.ok('error' in (await acc.resetPassword(db, second, 'another-pass')), 'other links die too');
  assert.equal(await acc.userForSession(db, session), null);
  assert.ok('error' in (await acc.logIn(db, person.email, person.password)));
  assert.match((await drain(db))[0].subject, /was changed/);
  await acc.requestPasswordReset(db, person.email);
  const late = /token=([\w-]+)/.exec((await drain(db))[0].text)![1];
  await db.exec('UPDATE password_resets SET expires_at = 1');
  assert.ok('error' in (await acc.resetPassword(db, late, 'another-pass')));
});

test('application emails, undo window and retries', async () => {
  const db = await freshDb();
  await acc.createAdmin(db, { name: 'Boss', email: 'boss@example.com', password: 'long-enough' });
  const worker = idOf(await acc.createWorker(db, { ...person, name: '<b>Ada</b> Test' }));
  await acc.saveProfile(db, worker, profile);
  const id = idOf(await opp.saveOpportunity(db, job));
  await opp.apply(db, worker, id, 'hi');
  const first = await drain(db);
  assert.deepEqual(first.map((m) => m.to), ['ada@example.com', 'boss@example.com']);
  assert.doesNotMatch(first[1].html, /<b>Ada/);
  assert.doesNotMatch(JSON.stringify(first), /SECRET/);
  const app = (await opp.applicationFor(db, worker, id))!.id;

  await opp.setApplicationStatus(db, app, 'declined');
  assert.equal((await drain(db)).length, 0, 'waits before sending');
  await opp.setApplicationStatus(db, app, 'submitted');
  assert.equal((await drain(db, DECISION_DELAY)).length, 0, 'undo cancels it');
  await opp.setApplicationStatus(db, app, 'shortlisted');
  await opp.setApplicationStatus(db, app, 'accepted');
  assert.equal(await opp.setApplicationStatus(db, app, 'accepted'), false, 'no repeat email');

  const now = Date.now() + DECISION_DELAY;
  const log = console.error;
  console.error = () => {};
  await sendDue(db, async () => { throw new Error('down'); }, now);
  console.error = log;
  assert.equal((await drain(db, DECISION_DELAY)).length, 0, 'backs off after a failure');
  const final = await drain(db, DECISION_DELAY + 130_000);
  assert.deepEqual(final.map((m) => m.subject), ['You’ve been chosen: Sew uniforms']);
});

test('transactions: all or nothing, and one at a time', async () => {
  const db = await freshDb();
  const add = (on: Db, email: string) => on.prepare('INSERT INTO login_failures (email, at) VALUES (?, 1)').run(email);
  const count = async () => (await db.prepare('SELECT count(*) AS n FROM login_failures').get())?.n;
  await assert.rejects(db.transaction(async (tx) => { await add(tx, 'a'); throw new Error('stop'); }), /stop/);
  assert.equal(await count(), 0);
  await Promise.all([1, 2, 3].map((n) => db.transaction(async (tx) => { await add(tx, `x${n}`); await add(tx, `y${n}`); })));
  assert.equal(await count(), 6);
});

test('only one first admin can be created', async () => {
  const db = await freshDb();
  assert.equal(await acc.hasAdmin(db), false);
  const make = (email: string) => acc.createFirstAdmin(db, { name: 'Boss', email, password: 'long-enough' });
  const results = await Promise.all([make('one@example.com'), make('two@example.com')]);
  assert.equal(results.filter((r) => 'id' in r).length, 1);
  assert.equal(await acc.hasAdmin(db), true);
});

test('setup code must be long and exact', () => {
  process.env.SETUP_CODE = 'short';
  assert.equal(isSetupCode('short'), false);
  process.env.SETUP_CODE = 'a-long-enough-code-1';
  assert.equal(isSetupCode('a-long-enough-code-2'), false);
  assert.equal(isSetupCode(' a-long-enough-code-1 '), true);
  delete process.env.SETUP_CODE;
  assert.equal(isSetupCode(''), false);
});

test('uploads: checked, limited, replaced and private', async () => {
  const db = await freshDb();
  const id = idOf(await acc.createWorker(db, person));
  const otherId = idOf(await acc.createWorker(db, { ...person, email: 'b@example.com' }));
  const viewer = (id: number, role: acc.User['role'] = 'worker') => ({ id, role, name: '', email: '' });
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 1]);
  const pdf = Buffer.from('%PDF-1.7 hello');
  const onDisk = () => readdirSync(path.join(process.env.FILES_PATH!, 'workers', String(id))).length;
  const fileId = (r: object) => { assert.ok('id' in r, JSON.stringify(r)); return r.id as string; };

  for (const [kind, bytes] of [['cv', jpg], ['photo', pdf], ['photo', Buffer.from('<svg/>')], ['photo', Buffer.alloc(0)], ['../x', jpg], ['cv', Buffer.concat([pdf, Buffer.alloc(4 * 1024 * 1024)])]] as const)
    assert.ok('error' in (await files.addFile(db, id, kind, 'x', bytes)), kind);

  const first = fileId(await files.addFile(db, id, 'cv', '../../my\n cv.pdf', pdf));
  assert.equal((await files.listFiles(db, id))[0].name, '.... my cv.pdf'.replace(' ', ''));
  const second = fileId(await files.addFile(db, id, 'cv', 'new.pdf', pdf));
  assert.deepEqual((await files.listFiles(db, id)).map((f) => f.id), [second], 'a new CV replaces the old one');
  assert.equal(onDisk(), 1);
  assert.equal(await files.findFileFor(db, viewer(id), first), null);

  const found = await files.findFileFor(db, viewer(id), second);
  assert.equal(Buffer.from((await load(found!.key)) as Uint8Array).toString(), pdf.toString());
  assert.equal(await files.findFileFor(db, viewer(otherId), second), null, 'other workers cannot open it');
  assert.ok(await files.findFileFor(db, viewer(99, 'admin'), second));
  assert.equal(await files.removeFile(db, otherId, second), false, 'or delete it');

  const many = await Promise.all(Array.from({ length: 8 }, () => files.addFile(db, id, 'work', 'w.jpg', jpg)));
  assert.equal(many.filter((r) => 'id' in r).length, 5);
  assert.equal(onDisk(), 6, 'refused uploads leave nothing behind');
  assert.equal(await files.removeFile(db, id, second), true);
  assert.equal(onDisk(), 5);
  let last: object = {};
  for (let i = 0; i < 30; i++) last = await files.addFile(db, id, 'photo', 'p.jpg', jpg);
  assert.match((last as acc.Failure).error, /tomorrow/);
  await files.removeAllFiles(db, [id]);
  assert.equal(onDisk(), 0);
});
