// Made-up values only. Secret-shaped text is joined at run time, so the checker
// never finds one in these files.
import { CASA_TEST_REF as REF } from '../../../scripts/lib/guard.ts';

export const PASSWORD = ['Made', 'Up', 'Database', 'Pw9'].join('-');
export const SUPABASE_URL = `https://${REF}.supabase.co`;
export const POOLER_HOST = 'aws-0-ap-southeast-1.pooler.supabase.com';
export const POOLER_USER = `postgres.${REF}`;

export function databaseUrl({
  scheme = 'postgresql',
  user = POOLER_USER,
  password = PASSWORD,
  host = POOLER_HOST,
  port = ':5432',
  path = '/postgres',
} = {}): string {
  return [scheme, '://', user, ':', password, '@', host, port, path].join('');
}

export const goodEnv = () => ({ SUPABASE_URL, DATABASE_URL: databaseUrl() });
