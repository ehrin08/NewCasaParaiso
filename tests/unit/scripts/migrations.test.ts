// The SQL cannot be run without casa-test, so these read it. The database tests prove it.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { FUNCTIONS, TABLES } from '../../../scripts/lib/expected-rights.ts';

const folder = fileURLToPath(new URL('../../../supabase/migrations/', import.meta.url));
const files = readdirSync(folder).sort();
const sql = files
  .map((file) => readFileSync(folder + file, 'utf8'))
  .join('\n')
  .replace(/--.*$/gm, '')
  .replace(/\s+/g, ' ');

/** `app.f(p_x text, variadic p_y text[])` to `app.f(text,text[])`. */
const signature = (name: string, args: string) =>
  `${name}(${args
    .split(',')
    .map((arg) => arg.trim().split(' ').at(-1))
    .filter(Boolean)
    .join(',')})`;

const created = [...sql.matchAll(/create function (\S+?)\(([^)]*)\)(.*?) as \$\$/g)].map((m) => ({
  signature: signature(m[1], m[2]),
  options: m[3],
}));

const listed = (pattern: RegExp) =>
  [...sql.matchAll(pattern)].flatMap((m) => m[1].match(/\w+\.\w+\([^)]*\)/g) ?? []);

test('three migrations with timestamped names, in order', () => {
  expect(files.map((file) => file.replace(/^\d{14}_/, ''))).toEqual([
    'foundation.sql',
    'people.sql',
    'access.sql',
  ]);
});

test('exactly the planned functions', () => {
  expect(created.map((f) => f.signature).sort()).toEqual(Object.keys(FUNCTIONS).sort());
});

test('every function has an empty search_path', () => {
  for (const f of created) expect(f.options, f.signature).toContain("set search_path = ''");
});

test('api functions run with the caller rights', () => {
  for (const f of created.filter((f) => f.signature.startsWith('api.'))) {
    expect(f.options, f.signature).toContain('security invoker');
  }
});

test('every function is taken away from everyone, by name', () => {
  const revoked = listed(
    /revoke execute on function (.*?) from public, anon, authenticated, service_role;/g,
  );
  expect(revoked.sort()).toEqual(Object.keys(FUNCTIONS).sort());
});

test.each(['anon', 'authenticated', 'service_role', 'public'])('execute granted to %s', (role) => {
  const granted = listed(new RegExp(`grant execute on function ([^;]*?) to ${role};`, 'g'));
  const wanted = Object.entries(FUNCTIONS)
    .filter(([, roles]) => roles.includes(role))
    .map(([name]) => name);
  expect(granted.sort()).toEqual(wanted.sort());
});

test('every grant is one of the forms read above', () => {
  const grants = sql.match(/\bgrant [^;]*;/g) ?? [];
  for (const grant of grants) {
    expect(grant).toMatch(
      /^grant (usage on schema app, api to anon, authenticated, service_role|execute on function .* to (anon|authenticated));$/,
    );
  }
});

describe('tables', () => {
  test('exactly the planned tables, each with row-level security and no policy', () => {
    const tables = [...sql.matchAll(/create table (\S+)/g)].map((m) => m[1]);
    expect(tables.sort()).toEqual([...TABLES].sort());
    for (const table of TABLES) {
      expect(sql).toContain(`alter table ${table} enable row level security;`);
    }
    expect(sql).not.toMatch(/create policy/i);
    expect(sql).toContain(
      'revoke all on all tables in schema app from public, anon, authenticated, service_role;',
    );
    expect(sql).toContain(
      'revoke all on all sequences in schema app from public, anon, authenticated, service_role;',
    );
  });
});

test('the role check is null-safe and future functions start closed', () => {
  expect(sql).toContain('if (v_me.role = any (p_roles)) is not true then');
  expect(sql).toContain('if v_me.is_active is not true then');
  expect(sql).toContain(
    'alter default privileges for role postgres revoke execute on functions from public;',
  );
});
