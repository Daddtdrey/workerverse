// Fills the site with made-up jobs and workers for previews. Remove them with: npm run demo-data -- --remove
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createWorker, saveProfile } from '../lib/accounts.ts';
import { getDb } from '../lib/db.ts';
import { removeAllFiles } from '../lib/files.ts';
import { saveOpportunity } from '../lib/opportunities.ts';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

const DOMAIN = '@demo.example'; // .example addresses can never belong to a real person
const TAG = '[DEMO]';

type Job = [title: string, category: string, type: string, area: string, pay: string, hours: string, description: string, beginner: boolean, status: string];
const JOBS: Job[] = [
  ['Bridal makeup artist for a Saturday wedding', 'Services', 'Short gig', 'Lekki, Lagos', '₦60,000 for the day', 'One Saturday, 6am to 1pm', 'Do makeup for the bride and three bridesmaids at the family home.\n\nBring your own kit. Transport is paid on top of the fee.', false, 'open'],
  ['Social media assistant for a food brand', 'Digital and tech', 'Part-time', 'Remote', '₦90,000 a month', '3 hours a day, Monday to Friday', 'Plan and post on Instagram and TikTok, reply to comments and send a short weekly report.\n\nYou need a smartphone and steady internet.', true, 'open'],
  ['Tailor to sew 40 school uniforms', 'Trades', 'Short gig', 'Surulere, Lagos', '₦140,000 total', 'Two weeks', 'Cut and sew 40 primary school uniforms from a sample. Fabric and thread are supplied.\n\nYou can work from your own shop.', false, 'open'],
  ['Hair braider for a busy salon', 'Services', 'Full-time', 'Wuse 2, Abuja', '₦110,000 a month', 'Tuesday to Sunday, 9am to 6pm', 'Braid, wash and style hair for walk-in and booked clients. You should be confident with knotless braids and cornrows.', false, 'open'],
  ['Photographer for a graduation party', 'Creative', 'Short gig', 'Bodija, Ibadan', '₦55,000 for the event', 'One evening, 4pm to 9pm', 'Take portraits and candid photos of about 80 guests. Deliver 60 edited photos within five days.', false, 'open'],
  ['Maths and English home tutor', 'Business and education', 'Part-time', 'Gbagada, Lagos', '₦5,000 an hour', 'Tuesdays and Thursdays, 4pm to 6pm', 'Help two pupils in JSS1 and JSS3 with homework and exam practice. Patience matters more than experience.', true, 'open'],
  ['Event ushers for a two-day conference', 'Services', 'Short gig', 'Victoria Island, Lagos', '₦18,000 a day', 'Two days, 7am to 5pm', 'Welcome guests, check names and guide people to their seats. We need eight people. Lunch and training are provided.', true, 'open'],
  ['Junior web developer internship', 'Digital and tech', 'Internship', 'Yaba, Lagos', '₦120,000 a month', 'Three months, Monday to Friday', 'Work with a small team on real websites. You should know basic HTML, CSS and JavaScript, and have one project to show.', true, 'open'],
  ['Electrician to rewire a three-bedroom flat', 'Trades', 'Short gig', 'Gwarinpa, Abuja', '₦180,000 total', 'About one week', 'Replace old wiring, sockets and the main board. Materials are paid for separately.\n\nShow proof of training or past work.', false, 'open'],
  ['Children’s football coach', 'Sports and performance', 'Part-time', 'GRA, Port Harcourt', '₦80,000 a month', 'Saturdays and Sundays, 8am to 11am', 'Coach children aged 7 to 12 on basic skills and teamwork. Another adult is always present.', false, 'open'],
  ['Video editor for short product clips', 'Creative', 'Part-time', 'Remote', '₦12,000 per video', 'About three videos a week', 'Edit phone footage into clips under one minute, with captions and music. Footage and brand files are supplied.', true, 'open'],
  ['Dancers for a music video', 'Sports and performance', 'Short gig', 'Ikeja, Lagos', '₦45,000 each', 'One rehearsal and one shoot day', 'Six Afrobeats dancers for a one-day shoot. Meals and transport are covered.', false, 'closed'],
  ['Shop assistant for a phone store', 'Business and education', 'Full-time', 'Computer Village, Ikeja', '₦95,000 a month', 'Monday to Saturday, 9am to 6pm', 'Help customers, keep stock records and take payments.', true, 'draft'],
];

type Person = [name: string, category: string, skills: string, area: string, availability: string, pay: string, bio: string];
const PEOPLE: Person[] = [
  ['Chiamaka Demo', 'Services', 'Bridal makeup, gele tying, wig styling', 'Ajah, Lagos', 'Weekends', '₦50,000 an event', 'Makeup artist for four years. I work clean, fast and on time.'],
  ['Tunde Demo', 'Digital and tech', 'HTML, CSS, JavaScript, WordPress', 'Yaba, Lagos', 'Any time', '₦120,000 a month', 'Self-taught developer looking for a first team to learn with.'],
  ['Aisha Demo', 'Services', 'Knotless braids, cornrows, hair care', 'Garki, Abuja', 'Any time', '₦100,000 a month', 'I learned braiding from my mother and trained at a salon for a year.'],
  ['Emeka Demo', 'Trades', 'House wiring, solar installation, repairs', 'Kubwa, Abuja', 'Weekdays', '₦25,000 a day', 'Trained electrician with a trade test certificate.'],
  ['Funmi Demo', 'Trades', 'Tailoring, school uniforms, ankara styles', 'Mushin, Lagos', 'Any time', '₦3,500 a uniform', 'I run a small sewing shop with two machines.'],
  ['Ibrahim Demo', 'Creative', 'Portraits, event photography, editing', 'Ibadan, Oyo', 'Weekends', '₦50,000 an event', 'I photograph birthdays, graduations and weddings.'],
  ['Blessing Demo', 'Business and education', 'Maths and English tutoring, exam practice', 'Maryland, Lagos', 'Evenings', '₦5,000 an hour', 'Education student who enjoys teaching children.'],
  ['Kelechi Demo', 'Sports and performance', 'Football coaching, fitness training', 'Port Harcourt, Rivers', 'Weekends', '', 'Former school team captain, now coaching juniors.'],
  ['Zainab Demo', 'Digital and tech', 'Instagram, TikTok, Canva, captions', 'Kaduna', 'Any time', '₦80,000 a month', 'I grew my own food page and want to do the same for a brand.'],
  ['Seun Demo', 'Creative', 'Video editing, CapCut, motion text', 'Abeokuta, Ogun', 'Evenings', '₦10,000 a video', ''],
];

type Application = [person: number, job: number, status: string, note: string];
const APPLICATIONS: Application[] = [
  [0, 0, 'shortlisted', 'I have done bridal makeup for four years and have a full kit. I can arrive by 5:30am.'],
  [2, 0, 'submitted', 'I mostly do hair, but I also do light makeup and can help the bridesmaids.'],
  [8, 1, 'submitted', 'I run a food page and know what gets people to comment and order.'],
  [9, 1, 'submitted', 'I can edit the videos as well as post them.'],
  [4, 2, 'accepted', 'I sew uniforms every August. My shop is in Mushin, close to Surulere.'],
  [2, 3, 'shortlisted', 'I live in Garki and knotless braids are my strongest style.'],
  [5, 4, 'submitted', 'I live in Ibadan and have covered several graduation parties.'],
  [6, 5, 'submitted', 'I teach both subjects and I am free on both days.'],
  [1, 7, 'shortlisted', 'I have built three small sites and I am keen to learn from a team.'],
  [3, 8, 'submitted', 'I have rewired flats in Kubwa and can show photos and my certificate.'],
  [7, 9, 'submitted', 'I coach juniors on Sundays already and love working with children.'],
  [9, 10, 'submitted', 'Short clips with captions are what I do every day.'],
  [8, 10, 'declined', 'I can edit simple clips in CapCut.'],
];

const db = await getDb();
const demoJobs = `SELECT id FROM opportunities WHERE employer_note LIKE '${TAG}%'`;
const demoUsers = `SELECT id FROM users WHERE email LIKE '%${DOMAIN}'`;

async function remove() {
  await removeAllFiles(db, (await db.prepare(demoUsers).all()).map((r) => Number(r.id)));
  await db.transaction(async (tx) => {
    await tx.exec(`DELETE FROM outbox WHERE recipient LIKE '%${DOMAIN}'`);
    await tx.exec(`DELETE FROM applications WHERE opportunity_id IN (${demoJobs}) OR user_id IN (${demoUsers})`);
    await tx.exec(`DELETE FROM opportunities WHERE id IN (${demoJobs})`);
    for (const table of ['profiles', 'sessions', 'password_resets'])
      await tx.exec(`DELETE FROM ${table} WHERE user_id IN (${demoUsers})`);
    await tx.exec(`DELETE FROM users WHERE id IN (${demoUsers})`);
  });
}

function must<T extends object>(result: T): Exclude<T, { error: string }> {
  if ('error' in result) throw new Error(String(result.error));
  return result as Exclude<T, { error: string }>;
}

async function add() {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  const password = randomBytes(6).toString('hex');
  const people: number[] = [];
  for (const [i, [name, category, skills, area, availability, expected_pay, bio]] of PEOPLE.entries()) {
    const email = name.split(' ')[0].toLowerCase() + DOMAIN;
    const { id } = must(await createWorker(db, { name, email, password, dob: `${1998 + (i % 8)}-0${1 + (i % 9)}-15` }));
    must(await saveProfile(db, id, {
      phone: `0700 000 00${String(i + 1).padStart(2, '0')}`, area, categories: [category], skills, bio, availability, expected_pay,
      links: i % 2 ? '' : 'https://example.com/my-work',
    }));
    await db.prepare('UPDATE users SET created_at = ? WHERE id = ?').run(daysAgo(20 - i), id);
    people.push(id);
  }
  // Added last to first, so the first job in the list above shows at the top of the site.
  const jobs: number[] = [];
  for (let i = JOBS.length - 1; i >= 0; i--) {
    const [title, category, job_type, area, pay, hours, description, beginner_friendly, status] = JOBS[i];
    const { id } = must(await saveOpportunity(db, {
      title, category, job_type, area, pay, hours, description, beginner_friendly, status,
      employer_note: `${TAG} Made-up job for previewing the site. There is no real employer.`,
    }));
    await db.prepare('UPDATE opportunities SET created_at = ? WHERE id = ?').run(daysAgo(i / 2), id);
    jobs[i] = id;
  }
  // Written directly rather than through apply(), so no emails go out.
  for (const [person, job, status, note] of APPLICATIONS)
    await db.prepare('INSERT INTO applications (opportunity_id, user_id, note, status, created_at) VALUES (?, ?, ?, ?, ?)').run(
      jobs[job], people[person], note, status, daysAgo(job / 3),
    );
  console.log(`Added ${JOBS.length} jobs, ${PEOPLE.length} workers and ${APPLICATIONS.length} applications.`);
  console.log(`To see the site as a worker, log in as chiamaka${DOMAIN} with password ${password}`);
}

const live = process.env.SITE_URL && !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(process.env.SITE_URL);
if (process.argv.includes('--remove')) {
  await remove();
  console.log('Demo data removed.');
} else if (live || process.env.TURSO_DATABASE_URL || process.env.NODE_ENV === 'production') {
  console.error('This looks like the live site, so no demo data was added.');
  process.exitCode = 1;
} else if (await db.prepare(`${demoUsers} UNION ALL ${demoJobs}`).get()) {
  console.error('Demo data is already there. To start again, first run: npm run demo-data -- --remove');
  process.exitCode = 1;
} else {
  try {
    await add();
  } catch (error) {
    await remove();
    throw error;
  }
}
