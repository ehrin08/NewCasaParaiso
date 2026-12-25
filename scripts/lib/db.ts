// The only database connection. Every script and test connects through here.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { assertCasaTest, type Env } from './guard.ts';

export const CERTIFICATE_PATH = fileURLToPath(
  new URL('../../certs/supabase-ca.crt', import.meta.url),
);

const HOW_TO_GET_IT =
  'Download it from the casa-test dashboard (Database > Settings, SSL Configuration) ' +
  'and save it as certs/supabase-ca.crt.';

function readCertificate(path: string): string {
  let certificate: string;
  try {
    certificate = readFileSync(path, 'utf8');
  } catch {
    throw new Error(
      `The database certificate certs/supabase-ca.crt is missing or unreadable. ${HOW_TO_GET_IT}`,
    );
  }
  if (!certificate.includes('-----BEGIN CERTIFICATE-----')) {
    throw new Error(`certs/supabase-ca.crt is not a certificate. ${HOW_TO_GET_IT}`);
  }
  return certificate;
}

export function connectionConfig(
  env: Env = process.env,
  certificatePath: string = CERTIFICATE_PATH,
): pg.ClientConfig {
  const { database } = assertCasaTest(env);
  // Separate parts, never the address: pg would let the address override the TLS settings.
  return {
    ...database,
    // Said outright, so NODE_TLS_REJECT_UNAUTHORIZED=0 cannot switch the check off.
    ssl: { ca: readCertificate(certificatePath), rejectUnauthorized: true },
    connectionTimeoutMillis: 10_000,
  };
}

/** A connected client. The caller ends it. */
export async function connect(env: Env = process.env): Promise<pg.Client> {
  const client = new pg.Client(connectionConfig(env));
  await client.connect();
  return client;
}
