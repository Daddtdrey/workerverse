import type { DatabaseSync } from 'node:sqlite';
import { siteUrl } from './config.ts';

type Message = { to: string; name: string; subject: string; lines: string[]; button?: [label: string, path: string] };

/** Pause before a decision is emailed, so an admin can undo a mistaken click. */
export const DECISION_DELAY = 5 * 60_000;
const MAX_ATTEMPTS = 6;
const GIVE_UP_AFTER = 24 * 3_600_000;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function render({ name, lines, button }: Message) {
  const all = [`Hello ${name.split(/\s+/)[0]},`, ...lines];
  const url = button && siteUrl() + button[1];
  const signOff = 'Workers Universe';
  const html = `<!doctype html><html lang="en"><body style="margin:0;padding:24px;background:#f7f4fd;font-family:Arial,sans-serif;color:#1f1235">
<div style="max-width:520px;margin:0 auto;padding:28px;background:#fff;border-radius:12px;font-size:16px;line-height:1.5">
${all.map((l) => `<p style="margin:0 0 16px">${escapeHtml(l)}</p>`).join('\n')}
${button ? `<p style="margin:24px 0"><a href="${escapeHtml(url!)}" style="display:inline-block;padding:12px 20px;background:#5a27b8;color:#fff;font-weight:bold;text-decoration:none;border-radius:8px">${escapeHtml(button[0])}</a></p>` : ''}
<p style="margin:0">${signOff}</p></div></body></html>`;
  const text = [...all, ...(button ? [`${button[0]}: ${url}`] : []), signOff].join('\n\n');
  return { html, text };
}

/** Adds an email to the queue. A message with the same key that has not gone out yet is replaced. */
function queue(db: DatabaseSync, message: Message, { key = null, delay = 0 }: { key?: string | null; delay?: number } = {}) {
  const { html, text } = render(message);
  if (key) cancel(db, key);
  const now = Date.now();
  db.prepare('INSERT INTO outbox (dedupe_key, recipient, subject, text, html, created_at, send_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    key, message.to, message.subject.replace(/\s+/g, ' '), text, html, now, now + delay,
  );
}

const cancel = (db: DatabaseSync, key: string) => db.prepare('DELETE FROM outbox WHERE dedupe_key = ?').run(key);
const decisionKey = (applicationId: number) => `decision:${applicationId}`;

export function emailResetLink(db: DatabaseSync, user: { name: string; email: string }, token: string) {
  queue(db, {
    to: user.email,
    name: user.name,
    subject: 'Reset your Workers Universe password',
    lines: [
      'Use the button below to choose a new password. The link works once and lasts for one hour.',
      'If you didn’t ask for this, ignore this email. Your password stays the same.',
    ],
    button: ['Choose a new password', `/reset-password?token=${token}`],
  });
}

export function emailPasswordChanged(db: DatabaseSync, user: { name: string; email: string }) {
  queue(db, {
    to: user.email,
    name: user.name,
    subject: 'Your Workers Universe password was changed',
    lines: ['Your password was just changed, and every device was logged out.', 'If this wasn’t you, reset your password now.'],
    button: ['Reset my password', '/forgot-password'],
  });
}

const applicationDetails = (db: DatabaseSync, where: string, ...params: number[]) =>
  db
    .prepare(
      `SELECT a.id, a.status, o.id AS opportunity_id, o.title, u.name, u.email
       FROM applications a JOIN opportunities o ON o.id = a.opportunity_id JOIN users u ON u.id = a.user_id WHERE ${where}`,
    )
    .get(...params) as
    | { id: number; status: string; opportunity_id: number; title: string; name: string; email: string }
    | undefined;

export function emailApplicationSent(db: DatabaseSync, userId: number, opportunityId: number) {
  const a = applicationDetails(db, 'a.user_id = ? AND a.opportunity_id = ?', userId, opportunityId);
  if (!a) return;
  queue(db, {
    to: a.email,
    name: a.name,
    subject: `We got your application: ${a.title}`,
    lines: [`Your application for “${a.title}” has been sent. We’ll email you when there’s a decision.`, 'You never have to pay to apply or to get a job with us.'],
    button: ['See my applications', '/dashboard'],
  });
  for (const admin of db.prepare("SELECT name, email FROM users WHERE role = 'admin'").all()) {
    queue(db, {
      to: String(admin.email),
      name: String(admin.name),
      subject: `New applicant: ${a.title}`,
      lines: [`${a.name} applied for “${a.title}”.`],
      button: ['Review applicants', `/admin/opportunities/${a.opportunity_id}`],
    });
  }
}

const DECISIONS: Record<string, { subject: string; lines: (title: string) => string[] }> = {
  shortlisted: {
    subject: 'You’re on the shortlist',
    lines: (t) => [`You’ve been shortlisted for “${t}”. Nothing is confirmed yet. We’ll email you when there’s a final decision.`],
  },
  accepted: {
    subject: 'You’ve been chosen',
    lines: (t) => [`Good news: you’ve been chosen for “${t}”.`, 'We’ll contact you by phone or email to arrange the work, so keep your phone close.'],
  },
  declined: {
    subject: 'Update on your application',
    lines: (t) => [`You weren’t selected for “${t}” this time. Thank you for applying.`, 'Other work may suit you, so take a look at what’s open.'],
  },
};

/** Call after a status change. Replaces any decision email still waiting, or cancels it if there is nothing to say. */
export function emailDecision(db: DatabaseSync, applicationId: number) {
  const a = applicationDetails(db, 'a.id = ?', applicationId);
  cancel(db, decisionKey(applicationId));
  const decision = a && DECISIONS[a.status];
  if (!a || !decision) return;
  queue(
    db,
    {
      to: a.email,
      name: a.name,
      subject: `${decision.subject}: ${a.title}`,
      lines: decision.lines(a.title),
      button: a.status === 'declined' ? ['See open work', '/opportunities'] : ['See my applications', '/dashboard'],
    },
    { key: decisionKey(applicationId), delay: DECISION_DELAY },
  );
}

export type OutgoingEmail = { to: string; subject: string; text: string; html: string };

/** Sends everything that is due. Failures wait longer each time, then are dropped. */
export async function sendDue(db: DatabaseSync, send: (email: OutgoingEmail) => Promise<unknown>, now = Date.now()) {
  db.prepare('DELETE FROM outbox WHERE attempts >= ? OR created_at < ?').run(MAX_ATTEMPTS, now - GIVE_UP_AFTER);
  let sent = 0;
  for (;;) {
    // Claiming moves send_at forward first, so two senders never take the same email.
    const row = db
      .prepare(
        `UPDATE outbox SET attempts = attempts + 1, send_at = ? + 120000 * (1 << attempts)
         WHERE id = (SELECT id FROM outbox WHERE send_at <= ? AND attempts < ? ORDER BY id LIMIT 1) RETURNING *`,
      )
      .get(now, now, MAX_ATTEMPTS);
    if (!row) return sent;
    try {
      await send({ to: String(row.recipient), subject: String(row.subject), text: String(row.text), html: String(row.html) });
      db.prepare('DELETE FROM outbox WHERE id = ?').run(row.id);
      sent++;
    } catch (error) {
      console.error(`Email ${row.id} failed (attempt ${row.attempts} of ${MAX_ATTEMPTS}):`, error instanceof Error ? error.message : error);
    }
  }
}
