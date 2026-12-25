export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { siteUrl } = await import('./lib/config.ts');
  siteUrl(); // Stops the server early if the public address is missing in production.
  const { flushOutbox, mailReady } = await import('./lib/mailer.ts');
  if (!mailReady)
    console.warn(
      process.env.NODE_ENV === 'production'
        ? 'Email is not set up, so nothing will be sent. Set SMTP_HOST and EMAIL_FROM.'
        : 'Email is not set up. Emails are saved in data/emails instead of being sent.',
    );
  // Picks up delayed decisions and retries.
  setInterval(flushOutbox, 20_000).unref();
}
