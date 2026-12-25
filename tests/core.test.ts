import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as acc from '../lib/accounts.ts';
import { openDb } from '../lib/db.ts';
import { DECISION_DELAY, sendDue, type OutgoingEmail } from '../lib/emails.ts';
import * as opp from '../lib/opportunities.ts';

const person = { name: 'Ada Test', email: 'Ada@Example.com ', password: 'long-enough', dob: '2000-02-01' };
const profile = {
  phone: '0803 123 4567', area: 'North side', categories: ['Trades'], skills: 'Tailoring', bio: '',
  availability: 'Weekends', expected_pay: '', links: 'https://example.com/work',
};
const job = {
  title: 'Sew uniforms', category: 'Trades', job_type: 'Short gig', area: 'North side', pay: '100', hours: '2 days',
  description: 'Sew 10 uniforms', beginner_friendly: true, status: 'open', employer_note: 'SECRET employer phone',
};
const idOf = (r: object) => {
  assert.ok('id' in r, JSON.stringify(r));
  return r.id as number;
};

test('age limit falls on the 18th birthday', () => {
  assert.equal(acc.isOldEnough('2008-06-15', new Date('2026-06-14T22:59:00Z')), false);
  assert.equal(acc.isOldEnough('2008-06-15', new Date('2026-06-14T23:01:00Z')), true);
});

test('sign-up rejects minors, bad dates and duplicate emails', async () => {
  const db = openDb(':memory:');
  const young = `${new Date().getFullYear() - 10}-01-01`;
  assert.equal((await acc.createWorker(db, { ...person, dob: young }) as acc.Failure).field, 'dob');
  assert.equal((await acc.createWorker(db, { ...person, dob: '2000-02-31' }) as acc.Failure).field, 'dob');
  assert.equal((await acc.createWorker(db, { ...person, password: 'short' }) as acc.Failure).field, 'password');
  idOf(await acc.createWorker(db, person));
  assert.equal((await acc.createWorker(db, { ...person, email: 'ada@example.com' }) as acc.Failure).field, 'email');
});

test('login, sessions and lockout', async () => {
  const db = openDb(':memory:');
  const id = idOf(await acc.createWorker(db, person));
  assert.equal(idOf(await acc.logIn(db, 'ADA@example.com', person.password)), id);
  const { token } = acc.startSession(db, id);
  assert.equal(acc.userForSession(db, token)?.role, 'worker');
  assert.equal(acc.userForSession(db, 'nope'), null);
  acc.endSession(db, token);
  assert.equal(acc.userForSession(db, token), null);
  await Promise.all(Array.from({ length: 12 }, () => acc.logIn(db, person.email, 'wrong-password')));
  assert.match((await acc.logIn(db, person.email, person.password) as acc.Failure).error, /Too many/);
});

test('profile validation refuses unsafe links and unknown talents', async () => {
  const db = openDb(':memory:');
  const id = idOf(await acc.createWorker(db, person));
  assert.ok('error' in acc.saveProfile(db, id, { ...profile, links: 'javascript:alert(1)' }));
  assert.ok('error' in acc.saveProfile(db, id, { ...profile, categories: ['Hacking'] }));
  assert.deepEqual(acc.saveProfile(db, id, profile), { ok: true });
  assert.deepEqual(acc.getProfile(db, id)?.links, ['https://example.com/work']);
  assert.equal(acc.listWorkers(db, 'tailor').length, 1);
});

test('employer note stays private and drafts stay hidden', () => {
  const db = openDb(':memory:');
  const open = idOf(opp.saveOpportunity(db, job));
  const draft = idOf(opp.saveOpportunity(db, { ...job, status: 'draft' }));
  assert.deepEqual(opp.listOpen(db).map((o) => o.id), [open]);
  assert.equal(opp.getPublicOpportunity(db, draft), null);
  assert.doesNotMatch(JSON.stringify([opp.listOpen(db), opp.getPublicOpportunity(db, open)]), /SECRET/);
  assert.equal(opp.getOpportunityForAdmin(db, open)?.employer_note, job.employer_note);
  assert.equal(opp.listOpen(db, { q: 'UNIFORMS', category: 'Trades', type: 'Short gig', area: 'north' }).length, 1);
  assert.equal(opp.listOpen(db, { q: '%' }).length, 0);
  assert.ok('error' in opp.saveOpportunity(db, { ...job, pay: ' ' }));
});

test('application lifecycle', async () => {
  const db = openDb(':memory:');
  const worker = idOf(await acc.createWorker(db, person));
  const other = idOf(await acc.createWorker(db, { ...person, email: 'b@example.com' }));
  const id = idOf(opp.saveOpportunity(db, job));
  assert.match((opp.apply(db, worker, id, 'hi') as acc.Failure).error, /profile/);
  acc.saveProfile(db, worker, profile);
  assert.deepEqual(opp.apply(db, worker, id, 'hi'), { ok: true });
  assert.match((opp.apply(db, worker, id, 'hi') as acc.Failure).error, /already/);
  const app = opp.applicationFor(db, worker, id)!;
  assert.equal(opp.withdraw(db, other, app.id), false);
  assert.equal(opp.withdraw(db, worker, app.id), true);
  assert.equal(opp.setApplicationStatus(db, app.id, 'accepted'), false);
  assert.deepEqual(opp.apply(db, worker, id, 'again'), { ok: true });
  assert.equal(opp.setApplicationStatus(db, app.id, 'withdrawn'), false);
  assert.equal(opp.setApplicationStatus(db, app.id, 'accepted'), true);
  assert.equal(opp.withdraw(db, worker, app.id), false);
  assert.equal(opp.applicantsFor(db, id)[0].phone, '+234 803 123 4567');
  assert.equal(opp.listForAdmin(db)[0].applicants, 1);
  opp.saveOpportunity(db, { ...job, status: 'closed' }, id);
  acc.saveProfile(db, other, profile);
  assert.match((opp.apply(db, other, id, 'hi') as acc.Failure).error, /closed/);
});

test('Nigerian mobile numbers', () => {
  for (const good of ['08031234567', '+234 803 123 4567', '2348031234567', '+234 (0)803-123-4567'])
    assert.equal(acc.nigerianMobile(good), '+234 803 123 4567', good);
  for (const bad of ['', '12345', '+1 555 010 0100', '0803123456', '05031234567']) assert.equal(acc.nigerianMobile(bad), null, bad);
});

async function drain(db: ReturnType<typeof openDb>, later = 0) {
  const sent: OutgoingEmail[] = [];
  await sendDue(db, async (e) => sent.push(e), Date.now() + later);
  return sent;
}

test('password reset: single use, expiry, logout everywhere, limits', async () => {
  const db = openDb(':memory:');
  const id = idOf(await acc.createWorker(db, person));
  const session = acc.startSession(db, id).token;
  acc.requestPasswordReset(db, 'nobody@example.com');
  assert.equal((await drain(db)).length, 0);
  for (let i = 0; i < 5; i++) acc.requestPasswordReset(db, ' ADA@example.com');
  const mails = await drain(db);
  assert.equal(mails.length, 3);
  const [first, second] = mails.map((m) => /token=([\w-]+)/.exec(m.text)![1]);
  assert.equal(db.prepare('SELECT count(*) AS n FROM password_resets WHERE token_hash = ?').get(first)?.n, 0, 'token is stored hashed');
  assert.equal((await acc.resetPassword(db, first, 'short') as acc.Failure).field, 'password');
  const both = await Promise.all([acc.resetPassword(db, first, 'brand-new-pass'), acc.resetPassword(db, first, 'other-new-pass')]);
  assert.equal(both.filter((r) => 'ok' in r).length, 1, 'only one parallel use wins');
  assert.ok('error' in (await acc.resetPassword(db, second, 'another-pass')), 'other links die too');
  assert.equal(acc.userForSession(db, session), null);
  assert.ok('error' in (await acc.logIn(db, person.email, person.password)));
  assert.match((await drain(db))[0].subject, /was changed/);
  acc.requestPasswordReset(db, person.email);
  const late = /token=([\w-]+)/.exec((await drain(db))[0].text)![1];
  db.exec('UPDATE password_resets SET expires_at = 1');
  assert.ok('error' in (await acc.resetPassword(db, late, 'another-pass')));
});

test('application emails, undo window and retries', async () => {
  const db = openDb(':memory:');
  await acc.createAdmin(db, { name: 'Boss', email: 'boss@example.com', password: 'long-enough' });
  const worker = idOf(await acc.createWorker(db, { ...person, name: '<b>Ada</b> Test' }));
  acc.saveProfile(db, worker, profile);
  const id = idOf(opp.saveOpportunity(db, job));
  opp.apply(db, worker, id, 'hi');
  const first = await drain(db);
  assert.deepEqual(first.map((m) => m.to), ['ada@example.com', 'boss@example.com']);
  assert.doesNotMatch(first[1].html, /<b>Ada/);
  assert.doesNotMatch(JSON.stringify(first), /SECRET/);
  const app = opp.applicationFor(db, worker, id)!.id;

  opp.setApplicationStatus(db, app, 'declined');
  assert.equal((await drain(db)).length, 0, 'waits before sending');
  opp.setApplicationStatus(db, app, 'submitted');
  assert.equal((await drain(db, DECISION_DELAY)).length, 0, 'undo cancels it');
  opp.setApplicationStatus(db, app, 'shortlisted');
  opp.setApplicationStatus(db, app, 'accepted');
  assert.equal(opp.setApplicationStatus(db, app, 'accepted'), false, 'no repeat email');

  const now = Date.now() + DECISION_DELAY;
  const log = console.error;
  console.error = () => {};
  await sendDue(db, async () => { throw new Error('down'); }, now);
  console.error = log;
  assert.equal((await drain(db, DECISION_DELAY)).length, 0, 'backs off after a failure');
  const final = await drain(db, DECISION_DELAY + 130_000);
  assert.deepEqual(final.map((m) => m.subject), ['You’ve been chosen: Sew uniforms']);
});
