import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { getDb } from './db.ts';
import { DECISION_DELAY, sendDue, type OutgoingEmail } from './emails.ts';

const { SMTP_HOST, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM } = process.env;
const port = Number(process.env.SMTP_PORT || 465);
export const mailReady = Boolean(SMTP_HOST && EMAIL_FROM);
const production = process.env.NODE_ENV === 'production';

const transport = mailReady
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      // Never send a login or a reset link over an unencrypted connection.
      requireTLS: port !== 465 && !/^(localhost|127\.0\.0\.1)$/.test(SMTP_HOST!),
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
      connectionTimeout: 15_000,
      socketTimeout: 30_000,
    })
  : null;

/** Without an email account, development saves each email as a file you can open. */
async function saveToFile({ to, subject, text }: OutgoingEmail) {
  const folder = path.join(process.cwd(), 'data', 'emails');
  await mkdir(folder, { recursive: true });
  const name = `${new Date().toISOString().replace(/[:.]/g, '-')}-${to.replace(/[^a-z0-9]+/gi, '_')}.txt`;
  await writeFile(path.join(folder, name), `To: ${to}\nSubject: ${subject}\n\n${text}\n`);
}

export async function flushOutbox() {
  if (!transport && production) return; // Stays queued until email is set up.
  try {
    await sendDue(await getDb(), (email) => (transport ? transport.sendMail({ from: EMAIL_FROM, ...email }) : saveToFile(email)));
  } catch (error) {
    console.error('Could not process the email queue:', error);
  }
}

/** Sends a decision once its undo window ends. Needed where no timer keeps running between requests, such as Vercel. */
export async function flushAfterDecision() {
  if (!process.env.VERCEL) return flushOutbox();
  await new Promise((resolve) => setTimeout(resolve, DECISION_DELAY + 1000));
  await flushOutbox();
}
