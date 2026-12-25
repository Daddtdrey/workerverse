import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createAdmin } from '../lib/accounts.ts';
import { getDb } from '../lib/db.ts';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

const rl = createInterface({ input: process.stdin, output: process.stdout });
const lines = rl[Symbol.asyncIterator]();
async function ask(question: string) {
  process.stdout.write(question);
  const { value, done } = await lines.next();
  if (done) throw new Error('Cancelled');
  return value as string;
}

console.log('Create an admin account for Workers Universe.\n');
const name = await ask('Your name: ');
const email = await ask('Email: ');
const password = await ask('Password (8+ characters, shown as you type): ');
rl.close();

const result = await createAdmin(await getDb(), { name, email, password });
if ('error' in result) {
  console.error(`\n${result.error}`);
  process.exitCode = 1;
} else {
  console.log('\nDone. Log in at /login with that email and password.');
}
