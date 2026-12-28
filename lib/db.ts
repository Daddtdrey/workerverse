import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClient, type InStatement, type ResultSet } from '@libsql/client/web';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('worker', 'admin')),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  date_of_birth TEXT,
  created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  area TEXT NOT NULL,
  categories TEXT NOT NULL,
  skills TEXT NOT NULL,
  bio TEXT NOT NULL,
  availability TEXT NOT NULL,
  expected_pay TEXT NOT NULL,
  links TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS login_failures (
  email TEXT NOT NULL,
  at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS login_failures_email ON login_failures (email, at);
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY,
  dedupe_key TEXT,
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  text TEXT NOT NULL,
  html TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  send_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
) STRICT;
CREATE TABLE IF NOT EXISTS opportunities (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  job_type TEXT NOT NULL,
  area TEXT NOT NULL,
  pay TEXT NOT NULL,
  hours TEXT NOT NULL,
  description TEXT NOT NULL,
  beginner_friendly INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('draft', 'open', 'closed')),
  employer_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY,
  opportunity_id INTEGER NOT NULL REFERENCES opportunities(id),
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('submitted', 'shortlisted', 'accepted', 'declined', 'withdrawn')),
  created_at TEXT NOT NULL,
  UNIQUE (opportunity_id, user_id)
) STRICT;
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('photo', 'cv', 'work')),
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS files_user ON files (user_id, kind);
CREATE TABLE IF NOT EXISTS uploads (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS uploads_user ON uploads (user_id, at);
`;

export type Value = string | number | null;
export type Row = Record<string, Value>;
type Statement = {
  get(...args: Value[]): Promise<Row | undefined>;
  all(...args: Value[]): Promise<Row[]>;
  run(...args: Value[]): Promise<{ changes: number }>;
};
export type Db = {
  prepare(sql: string): Statement;
  exec(sql: string): Promise<void>;
  /** Runs work as one unit: all of it is saved, or none of it. Inside, use only the `tx` it is given. */
  transaction<T>(work: (tx: Db) => Promise<T>): Promise<T>;
};

/** A database file on this computer. Calls take turns, so nothing slips into the middle of a transaction. */
export async function openFile(file: string): Promise<Db> {
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  raw.exec(SCHEMA);

  const plain = (row?: object) => row && ({ ...row } as Row); // React only accepts ordinary objects.
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => T | Promise<T>): Promise<T> => {
    const result = last.then(work);
    last = result.catch(() => {});
    return result;
  };
  const connect = (run: typeof inTurn, transaction: Db['transaction']): Db => ({
    prepare: (sql) => ({
      get: (...args) => run(() => plain(raw.prepare(sql).get(...args))),
      all: (...args) => run(() => raw.prepare(sql).all(...args).map((row) => plain(row)!)),
      run: (...args) => run(() => ({ changes: Number(raw.prepare(sql).run(...args).changes) })),
    }),
    exec: (sql) => run(() => raw.exec(sql)),
    transaction,
  });
  const tx = connect(async (work) => work(), (work) => work(tx));
  return connect(inTurn, (work) =>
    inTurn(async () => {
      raw.exec('BEGIN IMMEDIATE');
      try {
        const result = await work(tx);
        raw.exec('COMMIT');
        return result;
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    }),
  );
}

/** An online Turso database, for hosts without a permanent disk, such as Vercel. */
export async function openRemote(url: string, authToken?: string): Promise<Db> {
  const client = createClient({ url, authToken });
  type Runner = { execute(statement: InStatement): Promise<ResultSet>; executeMultiple(sql: string): Promise<void> };
  const connect = (runner: Runner, transaction: Db['transaction']): Db => {
    const execute = (sql: string, args: Value[]) =>
      runner.execute({ sql, args: args.map((a) => (Number.isSafeInteger(a) ? BigInt(a as number) : a)) });
    const all = async (sql: string, args: Value[]) => {
      const { columns, rows } = await execute(sql, args);
      return rows.map((row) => Object.fromEntries(columns.map((name, i) => [name, row[i]])) as Row);
    };
    return {
      prepare: (sql) => ({
        get: async (...args) => (await all(sql, args))[0],
        all: (...args) => all(sql, args),
        run: async (...args) => ({ changes: (await execute(sql, args)).rowsAffected }),
      }),
      exec: (sql) => runner.executeMultiple(sql),
      transaction,
    };
  };
  await client.executeMultiple(SCHEMA);
  return connect(client, async (work) => {
    const open = await client.transaction('write');
    try {
      const tx = connect(open, (inner) => inner(tx));
      const result = await work(tx);
      await open.commit();
      return result;
    } finally {
      open.close(); // Undoes everything if it was not committed.
    }
  });
}

function connect() {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, DATABASE_PATH, VERCEL } = process.env;
  if (TURSO_DATABASE_URL) return openRemote(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN);
  if (VERCEL) throw new Error('No database is connected. In Vercel, open Storage, add Turso, connect it to this project and redeploy.');
  return openFile(DATABASE_PATH || path.join(process.cwd(), 'data', 'workers-universe.db'));
}

// Kept on globalThis so hot reloads in development reuse one connection.
const store = globalThis as typeof globalThis & { __wuDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!store.__wuDb) {
    const opening = Promise.resolve().then(connect);
    store.__wuDb = opening;
    opening.catch(() => {
      if (store.__wuDb === opening) store.__wuDb = undefined; // Try again on the next request.
    });
  }
  return store.__wuDb;
}
