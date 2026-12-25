import { Banknote, Lock, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { CategoryIcon } from '@/components/category-icon.tsx';
import { Orbit } from '@/components/orbit.tsx';
import { OpportunityList } from '@/components/ui.tsx';
import { getDb } from '@/lib/db.ts';
import { listOpen } from '@/lib/opportunities.ts';
import { CATEGORIES } from '@/lib/options.ts';
import { currentUser } from '@/lib/session.ts';
import { showHirePage } from '@/lib/site.ts';

const EXAMPLES: Record<(typeof CATEGORIES)[number], string> = {
  'Digital and tech': 'Web design, social media, data entry',
  Creative: 'Photography, video, music, fashion',
  Trades: 'Electrical, plumbing, tailoring, repairs',
  Services: 'Hair, makeup, catering, events',
  'Business and education': 'Sales, admin, tutoring',
  'Sports and performance': 'Coaching, dance, acting',
};

const STEPS = [
  ['Show your talent', 'Join, tell us what you can do, and add links to your work if you have them.'],
  ['Apply for work', 'Pick the work that suits you and send a short note.'],
  ['Get the call', 'If you’re chosen, we contact you and arrange the work.'],
];

const PROMISES = [
  [Banknote, 'The pay is always shown', 'You know what you’ll earn before you apply.'],
  [ShieldCheck, 'You never pay us', 'Joining, applying and getting a job are all free.'],
  [Lock, 'Your details stay private', 'Only our team can see your profile and phone number.'],
] as const;

export default async function Home() {
  const user = await currentUser();
  const latest = (await listOpen(await getDb())).slice(0, 4);
  return (
    <>
      <section className="on-dark overflow-hidden bg-royal-deep text-white">
        <div className="mx-auto grid max-w-5xl items-center gap-12 px-5 py-14 md:grid-cols-[1.15fr_1fr] md:py-20">
          <div>
            <h1 className="text-5xl leading-[1.02] sm:text-6xl lg:text-7xl">Get paid for what you’re good at</h1>
            <p className="mt-6 max-w-md text-lg sm:text-xl">
              Show your talent, find paid work in Nigeria and apply in minutes. You don’t need a CV or past jobs to start.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {!user && <Link href="/signup" className="btn-sun">Join as a worker</Link>}
              <Link href="/opportunities" className={user ? 'btn-sun' : 'btn-outline'}>See open work</Link>
            </div>
            <p className="mt-5">Free for workers, 18 and over.</p>
          </div>
          <Orbit />
        </div>
      </section>

      <section className="page">
        <h2 className="text-3xl">What’s your talent?</h2>
        <ul className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORIES.map((c) => (
            <li key={c} className="panel group relative flex gap-4 transition-colors hover:border-royal">
              <span className="icon-tile"><CategoryIcon name={c} /></span>
              <div>
                <h3 className="text-lg leading-snug">
                  <Link className="after:absolute after:inset-0 after:rounded-2xl group-hover:text-royal" href={`/opportunities?category=${encodeURIComponent(c)}`}>{c}</Link>
                </h3>
                <p className="mt-1 text-soft">{EXAMPLES[c]}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y border-line bg-white">
        <div className="page">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-3xl">Latest work</h2>
            {!!latest.length && <Link href="/opportunities" className="link">See all open work</Link>}
          </div>
          <div className="mt-7">
            {latest.length ? (
              <OpportunityList items={latest} />
            ) : (
              <p className="max-w-prose text-lg text-soft">
                No work is open right now. Join and set up your profile so you’re ready to apply when it is.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="page">
        <h2 className="text-3xl">How it works</h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3">
          {STEPS.map(([title, body], i) => (
            <li key={title}>
              <span aria-hidden className="flex size-11 items-center justify-center rounded-full bg-royal font-display text-xl font-bold text-white">{i + 1}</span>
              <h3 className="mt-4 text-xl">{title}</h3>
              <p className="mt-1.5 text-soft">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-lilac">
        <div className="page grid gap-10 md:grid-cols-[1fr_1.6fr]">
          <h2 className="text-3xl">Made to be fair to workers</h2>
          <ul className="space-y-6">
            {PROMISES.map(([Icon, title, body]) => (
              <li key={title} className="flex gap-4">
                <Icon aria-hidden className="mt-0.5 shrink-0 text-royal" size={28} />
                <div><h3 className="text-xl">{title}</h3><p className="mt-1 text-soft">{body}</p></div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {showHirePage() && (
        <section className="page">
          <h2 className="text-3xl">Looking for someone to hire?</h2>
          <p className="mt-2 max-w-prose text-soft">Tell us what you need. We find the right person and handle the arrangements.</p>
          <Link href="/hire" className="btn-quiet mt-5">Contact us to hire</Link>
        </section>
      )}

      {!user && (
        <section className="on-dark bg-royal text-white">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-6 px-5 py-12">
            <h2 className="text-3xl">Ready to put your talent to work?</h2>
            <Link href="/signup" className="btn-sun">Join as a worker</Link>
          </div>
        </section>
      )}
    </>
  );
}
