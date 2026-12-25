// The first thing every script and test that touches Supabase runs.
// Rules: docs/decisions/0003-foundation-and-sign-in-design.md, section 10.

/** Public: it is part of the project's address. */
export const CASA_TEST_REF = 'rjcfqddxijxpnbdpiuxo';

export type Env = Record<string, string | undefined>;

export interface DatabaseTarget {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

/** Never carries the refused value, a cause or anything read from it. */
export class Refused extends Error {
  constructor() {
    super('Refused: this is not casa-test.');
    this.name = 'Refused';
  }
}

const HOST_NAME = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

function databaseTarget(value: string): DatabaseTarget {
  // pg lets query parameters replace the host and the TLS settings, so none are allowed.
  if (/[\s?#]/.test(value)) throw new Refused();

  let address: URL;
  let user: string;
  let password: string;
  try {
    address = new URL(value);
    user = decodeURIComponent(address.username);
    password = decodeURIComponent(address.password);
  } catch {
    // The original error holds the whole address. Drop it.
    throw new Refused();
  }

  const host = address.hostname;
  const pooler =
    user === `postgres.${CASA_TEST_REF}` &&
    HOST_NAME.test(host) &&
    host.endsWith('.pooler.supabase.com');
  const direct = user === 'postgres' && host === `db.${CASA_TEST_REF}.supabase.co`;
  const database = /^\/([A-Za-z0-9_-]+)$/.exec(address.pathname)?.[1];

  if (
    !['postgresql:', 'postgres:'].includes(address.protocol) ||
    !(pooler || direct) ||
    address.port !== '5432' ||
    !value.includes(`${host}:5432/`) ||
    !password ||
    !database
  ) {
    throw new Refused();
  }
  return { host, port: 5432, user, password, database };
}

export function assertCasaTest(env: Env = process.env): { url: string; database: DatabaseTarget } {
  const url = env.SUPABASE_URL;
  if (url !== `https://${CASA_TEST_REF}.supabase.co` || !env.DATABASE_URL) throw new Refused();
  return { url, database: databaseTarget(env.DATABASE_URL) };
}
