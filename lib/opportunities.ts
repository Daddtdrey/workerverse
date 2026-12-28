import type { Failure } from './accounts.ts';
import type { Db } from './db.ts';
import { emailApplicationSent, emailDecision } from './emails.ts';
import {
  ADMIN_STATUSES, CATEGORIES, JOB_TYPES, OPPORTUNITY_STATUSES,
  type ApplicationStatus, type OpportunityStatus,
} from './options.ts';

/** What anyone may see. The employer note is private and is never part of this. */
export type Opportunity = {
  id: number;
  title: string;
  category: string;
  job_type: string;
  area: string;
  pay: string;
  hours: string;
  description: string;
  beginner_friendly: number;
  status: OpportunityStatus;
  created_at: string;
};
export type OpportunityInput = Omit<Opportunity, 'id' | 'created_at' | 'beginner_friendly' | 'status'> & {
  beginner_friendly: boolean;
  status: string;
  employer_note: string;
};

const PUBLIC = 'id, title, category, job_type, area, pay, hours, description, beginner_friendly, status, created_at';

export async function listOpen(db: Db, filter: { q?: string; category?: string; type?: string; area?: string } = {}) {
  const rows = await db
    .prepare(
      `SELECT ${PUBLIC} FROM opportunities
       WHERE status = 'open'
         AND instr(lower(title || ' ' || description), lower(?)) > 0
         AND instr(lower(area), lower(?)) > 0
         AND (? = '' OR category = ?)
         AND (? = '' OR job_type = ?)
       ORDER BY id DESC LIMIT 100`,
    )
    .all(
      filter.q?.trim() ?? '', filter.area?.trim() ?? '',
      filter.category ?? '', filter.category ?? '', filter.type ?? '', filter.type ?? '',
    );
  return rows as Opportunity[];
}

export async function getPublicOpportunity(db: Db, id: number) {
  const row = await db.prepare(`SELECT ${PUBLIC} FROM opportunities WHERE id = ? AND status != 'draft'`).get(id);
  return row ? ({ ...row } as Opportunity) : null;
}

export async function getOpportunityForAdmin(db: Db, id: number) {
  const row = await db.prepare(`SELECT ${PUBLIC}, employer_note FROM opportunities WHERE id = ?`).get(id);
  return row ? ({ ...row } as Opportunity & { employer_note: string }) : null;
}

export async function listForAdmin(db: Db) {
  const rows = await db
    .prepare(
      `SELECT o.id, o.title, o.area, o.status, o.created_at,
         count(a.id) FILTER (WHERE a.status != 'withdrawn') AS applicants,
         count(a.id) FILTER (WHERE a.status = 'submitted') AS waiting
       FROM opportunities o LEFT JOIN applications a ON a.opportunity_id = o.id
       GROUP BY o.id ORDER BY o.status = 'closed', o.id DESC`,
    )
    .all();
  return rows as (Pick<Opportunity, 'id' | 'title' | 'area' | 'status' | 'created_at'> & { applicants: number; waiting: number })[];
}

export async function saveOpportunity(db: Db, input: OpportunityInput, id?: number): Promise<Failure | { id: number }> {
  const required = [
    ['title', 'Give the opportunity a title.', 120],
    ['area', 'Enter where the work is.', 100],
    ['pay', 'Enter the pay. Workers should always see it.', 100],
    ['hours', 'Enter the hours or dates.', 200],
    ['description', 'Describe the work.', 5000],
  ] as const;
  const text: Record<string, string> = {};
  for (const [field, message, max] of required) {
    text[field] = input[field].trim();
    if (!text[field]) return { error: message, field };
    if (text[field].length > max) return { error: `Keep this under ${max} characters.`, field };
  }
  if (!(CATEGORIES as readonly string[]).includes(input.category)) return { error: 'Choose a type of talent.', field: 'category' };
  if (!(JOB_TYPES as readonly string[]).includes(input.job_type)) return { error: 'Choose a job type.', field: 'job_type' };
  if (!(OPPORTUNITY_STATUSES as readonly string[]).includes(input.status)) return { error: 'Choose a status.', field: 'status' };
  const note = input.employer_note.trim();
  if (note.length > 2000) return { error: 'Keep the employer note under 2,000 characters.', field: 'employer_note' };

  const values = [
    text.title, input.category, input.job_type, text.area, text.pay, text.hours,
    text.description, input.beginner_friendly ? 1 : 0, input.status, note,
  ];
  if (id === undefined) {
    const row = await db
      .prepare(
        `INSERT INTO opportunities (title, category, job_type, area, pay, hours, description, beginner_friendly, status, employer_note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .get(...values, new Date().toISOString());
    return { id: Number(row!.id) };
  }
  const { changes } = await db
    .prepare(
      `UPDATE opportunities SET title = ?, category = ?, job_type = ?, area = ?, pay = ?, hours = ?,
         description = ?, beginner_friendly = ?, status = ?, employer_note = ? WHERE id = ?`,
    )
    .run(...values, id);
  return changes ? { id } : { error: 'This opportunity no longer exists.' };
}

export async function apply(db: Db, userId: number, opportunityId: number, rawNote: string): Promise<Failure | { ok: true }> {
  const note = rawNote.trim();
  if (!note || note.length > 1000)
    return { error: 'Write a short note, up to 1,000 characters, on why you suit this work.', field: 'note' };
  if (!(await db.prepare('SELECT 1 FROM profiles WHERE user_id = ?').get(userId)))
    return { error: 'Finish your profile before you apply.' };
  if (!(await db.prepare("SELECT 1 FROM opportunities WHERE id = ? AND status = 'open'").get(opportunityId)))
    return { error: 'This opportunity is closed.' };
  // A worker who withdrew may apply again; any other existing application stays as it is.
  const sent = await db.transaction(async (tx) => {
    const { changes } = await tx
      .prepare(
        `INSERT INTO applications (opportunity_id, user_id, note, status, created_at) VALUES (?, ?, ?, 'submitted', ?)
         ON CONFLICT (opportunity_id, user_id) DO UPDATE
           SET note = excluded.note, status = 'submitted', created_at = excluded.created_at
           WHERE applications.status = 'withdrawn'`,
      )
      .run(opportunityId, userId, note, new Date().toISOString());
    if (changes) await emailApplicationSent(tx, userId, opportunityId);
    return changes === 1;
  });
  return sent ? { ok: true } : { error: 'You have already applied for this.' };
}

export async function withdraw(db: Db, userId: number, applicationId: number) {
  return db.transaction(async (tx) => {
    const { changes } = await tx
      .prepare("UPDATE applications SET status = 'withdrawn' WHERE id = ? AND user_id = ? AND status IN ('submitted', 'shortlisted')")
      .run(applicationId, userId);
    if (changes) await emailDecision(tx, applicationId);
    return changes === 1;
  });
}

export async function setApplicationStatus(db: Db, applicationId: number, status: string) {
  if (!(ADMIN_STATUSES as readonly string[]).includes(status)) return false;
  return db.transaction(async (tx) => {
    const { changes } = await tx
      .prepare("UPDATE applications SET status = ? WHERE id = ? AND status NOT IN ('withdrawn', ?)")
      .run(status, applicationId, status);
    if (changes) await emailDecision(tx, applicationId);
    return changes === 1;
  });
}

export async function applicationFor(db: Db, userId: number, opportunityId: number) {
  const row = await db.prepare('SELECT id, status FROM applications WHERE user_id = ? AND opportunity_id = ?').get(userId, opportunityId);
  return row ? ({ ...row } as { id: number; status: ApplicationStatus }) : null;
}

export type ApplicationRow = {
  id: number; opportunity_id: number; user_id: number; note: string; status: ApplicationStatus; created_at: string;
  title: string; area: string; pay: string; opportunity_status: OpportunityStatus;
};

export async function applicationsByWorker(db: Db, userId: number) {
  const rows = await db
    .prepare(
      `SELECT a.*, o.title, o.area, o.pay, o.status AS opportunity_status
       FROM applications a JOIN opportunities o ON o.id = a.opportunity_id WHERE a.user_id = ? ORDER BY a.created_at DESC`,
    )
    .all(userId);
  return rows as ApplicationRow[];
}

export type Applicant = {
  id: number; user_id: number; note: string; status: ApplicationStatus; created_at: string;
  name: string; phone: string; area: string; skills: string; photo_id: string | null; cv_id: string | null;
};

export async function applicantsFor(db: Db, opportunityId: number) {
  const rows = await db
    .prepare(
      `SELECT a.id, a.user_id, a.note, a.status, a.created_at, u.name, p.phone, p.area, p.skills,
         (SELECT id FROM files WHERE user_id = a.user_id AND kind = 'photo') AS photo_id,
         (SELECT id FROM files WHERE user_id = a.user_id AND kind = 'cv') AS cv_id
       FROM applications a JOIN users u ON u.id = a.user_id JOIN profiles p ON p.user_id = a.user_id
       WHERE a.opportunity_id = ? ORDER BY a.status = 'withdrawn', a.id`,
    )
    .all(opportunityId);
  return rows as Applicant[];
}
