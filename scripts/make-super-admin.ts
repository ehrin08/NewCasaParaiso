// npm run admin:make: the one-time super admin step (AC-46 to AC-50). The email is asked
// for, and is not stored or printed. On casa-prod this needs a separate reviewed change.
// Design 0003, section 10.
import { createInterface } from 'node:readline/promises';
import { connect, connectionConfig } from './lib/db.ts';
import { assertCasaTest } from './lib/guard.ts';
import { reason } from './lib/safe.ts';
import { superAdminStep } from './lib/super-admin.ts';

async function main() {
  assertCasaTest();
  connectionConfig();

  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  let email: string;
  try {
    email = await prompt.question('Email of the verified account that becomes the owner: ');
  } finally {
    prompt.close();
  }

  const db = await connect();
  try {
    const result = await superAdminStep(db, email);
    console.log(result.message);
    if (!result.changed) process.exitCode = 1;
  } finally {
    await db.end();
  }
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(`The step failed and nothing was changed: ${reason(error)}`);
    process.exitCode = 1;
  }
}
