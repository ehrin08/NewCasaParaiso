import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { CERTIFICATE_PATH, connectionConfig } from '../../../scripts/lib/db.ts';
import { Refused } from '../../../scripts/lib/guard.ts';
import { databaseUrl, goodEnv, PASSWORD, POOLER_HOST, POOLER_USER, SUPABASE_URL } from './values.ts';

const dir = mkdtempSync(join(tmpdir(), 'casa-db-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

// Only the markers matter here; nothing connects.
const pem = '-----BEGIN CERTIFICATE-----\nbWFkZSB1cA==\n-----END CERTIFICATE-----\n';
const certificate = join(dir, 'ca.crt');
writeFileSync(certificate, pem);

function message(env: Record<string, string | undefined>, path: string): string {
  try {
    connectionConfig(env, path);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('it did not refuse');
}

test('the certificate is certs/supabase-ca.crt in the project', () => {
  expect(CERTIFICATE_PATH.replaceAll('\\', '/')).toMatch(/\/certs\/supabase-ca\.crt$/);
});

test('separate parts and TLS that checks the certificate and the host name', () => {
  const config = connectionConfig(goodEnv(), certificate);
  expect(config).toMatchObject({
    host: POOLER_HOST,
    port: 5432,
    user: POOLER_USER,
    password: PASSWORD,
    database: 'postgres',
  });
  expect(config.ssl).toEqual({ ca: pem, rejectUnauthorized: true });
  expect(config).not.toHaveProperty('connectionString');
});

describe('refusals', () => {
  test('the guard runs before anything else', () => {
    const env = { SUPABASE_URL, DATABASE_URL: databaseUrl({ path: '/postgres?sslmode=disable' }) };
    expect(() => connectionConfig(env, join(dir, 'absent.crt'))).toThrow(Refused);
  });

  test.each([
    ['missing', join(dir, 'absent.crt')],
    ['a folder', dir],
  ])('certificate %s: a clear message and no secrets', (_name, path) => {
    const text = message(goodEnv(), path);
    expect(text).toContain('certs/supabase-ca.crt');
    expect(text).toContain('Download');
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain(POOLER_USER);
  });

  test('a file that is not a certificate', () => {
    const path = join(dir, 'page.crt');
    writeFileSync(path, '<html>sign in</html>');
    expect(message(goodEnv(), path)).toContain('not a certificate');
  });
});
