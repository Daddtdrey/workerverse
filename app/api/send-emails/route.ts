import { flushOutbox } from '@/lib/mailer.ts';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Called daily by Vercel (see vercel.json) to retry unsent emails. Safe to be public: it only sends what is already due. */
export async function GET() {
  await flushOutbox();
  return new Response(null, { status: 204 });
}
