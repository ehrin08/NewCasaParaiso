import { inspect } from 'node:util';
import { describe, expect, test } from 'vitest';
import { assertCasaTest, CASA_TEST_REF as REF, Refused } from '../../../scripts/lib/guard.ts';
import { databaseUrl, goodEnv, PASSWORD, POOLER_HOST, SUPABASE_URL } from './values.ts';

function refusal(env: Record<string, string | undefined>): Error {
  try {
    assertCasaTest(env);
  } catch (error) {
    expect(error).toBeInstanceOf(Refused);
    return error as Error;
  }
  throw new Error('the guard let it through');
}

test('the casa-test project ref', () => {
  expect(REF).toBe('rjcfqddxijxpnbdpiuxo');
});

describe('accepted', () => {
  test('session pooler, split into its parts', () => {
    expect(assertCasaTest(goodEnv())).toEqual({
      url: SUPABASE_URL,
      database: {
        host: POOLER_HOST,
        port: 5432,
        user: `postgres.${REF}`,
        password: PASSWORD,
        database: 'postgres',
      },
    });
  });

  test('direct host, and the postgres scheme', () => {
    const url = databaseUrl({ scheme: 'postgres', user: 'postgres', host: `db.${REF}.supabase.co` });
    expect(assertCasaTest({ SUPABASE_URL, DATABASE_URL: url }).database.user).toBe('postgres');
  });

  test('an encoded password is decoded', () => {
    const url = databaseUrl({ password: 'a%40b%3Fc%23d' });
    expect(assertCasaTest({ SUPABASE_URL, DATABASE_URL: url }).database.password).toBe('a@b?c#d');
  });
});

describe('SUPABASE_URL must match exactly', () => {
  test.each([
    ['missing', undefined],
    ['empty', ''],
    ['another project', 'https://abcdefghijklmnopqrst.supabase.co'],
    ['plain http', `http://${REF}.supabase.co`],
    ['trailing slash', `${SUPABASE_URL}/`],
    ['path', `${SUPABASE_URL}/rest/v1`],
    ['port', `${SUPABASE_URL}:443`],
    ['query', `${SUPABASE_URL}?a=1`],
    ['upper case', SUPABASE_URL.toUpperCase()],
    ['look-alike suffix', `${SUPABASE_URL}.example.com`],
    ['look-alike domain', `https://${REF}.supabase.co.evil.test`],
    ['user info trick', `https://${REF}.supabase.co@evil.test`],
    ['space', ` ${SUPABASE_URL}`],
  ])('%s', (_name, url) => {
    expect(refusal({ ...goodEnv(), SUPABASE_URL: url }).message).toBe(
      'Refused: this is not casa-test.',
    );
  });
});

describe('DATABASE_URL', () => {
  const direct = `db.${REF}.supabase.co`;
  test.each([
    ['missing', undefined],
    ['empty', ''],
    ['not an address', 'casa-test'],
    ['other scheme', databaseUrl({ scheme: 'https' })],
    ['socket scheme', databaseUrl({ scheme: 'socket' })],
    ['?host=', databaseUrl({ path: '/postgres?host=evil.test' })],
    ['?sslmode=disable', databaseUrl({ path: '/postgres?sslmode=disable' })],
    ['any other parameter', databaseUrl({ path: '/postgres?application_name=x' })],
    ['a bare question mark', databaseUrl({ path: '/postgres?' })],
    ['a fragment', databaseUrl({ path: '/postgres#x' })],
    ['transaction pooler port', databaseUrl({ port: ':6543' })],
    ['no port', databaseUrl({ port: '' })],
    ['padded port', databaseUrl({ port: ':05432' })],
    ['pooler, plain user', databaseUrl({ user: 'postgres' })],
    ['pooler, another project', databaseUrl({ user: 'postgres.abcdefghijklmnopqrst' })],
    ['pooler, longer ref', databaseUrl({ user: `postgres.${REF}x` })],
    ['direct, pooler user', databaseUrl({ host: direct })],
    ['direct, other user', databaseUrl({ host: direct, user: 'admin' })],
    ['direct, another project', databaseUrl({ user: 'postgres', host: 'db.abcdefghijklmnopqrst.supabase.co' })],
    ['look-alike pooler', databaseUrl({ host: 'pooler.supabase.com.evil.test' })],
    ['look-alike pooler without a dot', databaseUrl({ host: 'evilpooler.supabase.com' })],
    ['the bare pooler domain', databaseUrl({ host: 'pooler.supabase.com' })],
    ['look-alike direct host', databaseUrl({ user: 'postgres', host: `${direct}.evil.test` })],
    ['encoded host', databaseUrl({ host: 'evil.test%2f.pooler.supabase.com' })],
    ['localhost', databaseUrl({ host: 'localhost' })],
    ['two hosts', databaseUrl({ host: `evil.test,${POOLER_HOST}` })],
    ['no password', databaseUrl({ password: '' })],
    ['broken encoding', databaseUrl({ password: '%E0%A4%A' })],
    ['no database', databaseUrl({ path: '' })],
    ['a deeper path', databaseUrl({ path: '/postgres/x' })],
    ['a newline', `${databaseUrl()}\n`],
    ['an unreadable address', databaseUrl({ port: ':99999999' })],
  ])('refuses %s', (_name, url) => {
    const error = refusal({ SUPABASE_URL, DATABASE_URL: url });
    expect(error.message).toBe('Refused: this is not casa-test.');
  });

  test('a refusal carries no part of the value, anywhere on the error', () => {
    for (const url of [
      databaseUrl({ port: ':99999999' }),
      databaseUrl({ host: 'evil.test' }),
      databaseUrl({ password: `${PASSWORD}%E0%A4%A` }),
    ]) {
      const shown = inspect(refusal({ SUPABASE_URL, DATABASE_URL: url }), { depth: 5, showHidden: true });
      expect(shown).not.toContain(PASSWORD);
      expect(shown).not.toContain('evil.test');
      expect(shown).not.toContain(POOLER_HOST);
    }
  });
});
