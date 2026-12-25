// The SQL cannot be run without casa-test, so these read it. The database tests prove it.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { FUNCTIONS, TABLES } from '../../../scripts/lib/expected-rights.ts';
import {
  STARTING_LIST,
  startingListProblem,
  startingListText,
} from '../../db/starting-list-file.ts';

const folder = fileURLToPath(new URL('../../../supabase/migrations/', import.meta.url));
const files = readdirSync(folder).sort();
const plain = (text: string) => text.replace(/--.*$/gm, '').replace(/\s+/g, ' ');
const texts = files.map((file) => ({ file, sql: plain(readFileSync(folder + file, 'utf8')) }));
const sql = texts.map((t) => t.sql).join(' ');

/** `app.f(p_x text, variadic p_y text[])` to `app.f(text,text[])`. */
const signature = (name: string, args: string) =>
  `${name}(${args
    .split(',')
    .map((arg) => arg.trim().split(' ').at(-1))
    .filter(Boolean)
    .join(',')})`;

const created = [...sql.matchAll(/create function (\S+?)\(([^)]*)\)(.*?) as \$\$(.*?)\$\$;/g)].map(
  (m) => ({
    signature: signature(m[1], m[2]),
    args: m[2],
    options: m[3],
    body: m[4].trim(),
  }),
);
const named = (name: string) => created.find((f) => f.signature.startsWith(`${name}(`))!;

const listed = (pattern: RegExp) =>
  [...sql.matchAll(pattern)]
    .flatMap((m) => m[1].match(/\w+\.\w+\([^)]*\)/g) ?? [])
    .map((name) => name.replace(/\s/g, ''));

test('the planned migrations with timestamped names, in order', () => {
  for (const file of files) expect(file).toMatch(/^\d{14}_[a-z_]+\.sql$/);
  expect(files.map((file) => file.replace(/^\d{14}_/, ''))).toEqual([
    'foundation.sql',
    'people.sql',
    'access.sql',
    'catalogue_tables.sql',
    'catalogue_functions.sql',
    'catalogue_history.sql',
    // Only once the starting list has been moved in.
    ...(STARTING_LIST.startsWith('supabase/migrations/') ? ['catalogue_starting_list.sql'] : []),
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

test('only the functions people may run, and the three from before, run as the owner', () => {
  const definer = created
    .filter((f) => f.options.includes('security definer'))
    .map((f) => f.signature)
    .sort();
  const granted = Object.entries(FUNCTIONS)
    .filter(([name, roles]) => name.startsWith('app.') && roles.includes('authenticated'))
    .map(([name]) => name);
  expect(definer).toEqual(
    [
      ...granted,
      'app.handle_new_user()',
      'app.handle_user_email_change()',
      'app.require_role(text[])',
    ].sort(),
  );
});

test('no parameter has a default', () => {
  for (const f of created) expect(f.args, f.signature).not.toMatch(/\bdefault\b|=/i);
});

test('every function is taken away from everyone, by name', () => {
  const revoked = listed(
    /revoke execute on function (.*?) from public, anon, authenticated, service_role;/g,
  );
  expect(revoked.sort()).toEqual(Object.keys(FUNCTIONS).sort());
});

test('each function is revoked in the file that makes it, before any grant', () => {
  for (const { file, sql: text } of texts) {
    const grant = text.search(/\bgrant execute\b/);
    for (const m of text.matchAll(/create function (\S+?)\(([^)]*)\)/g)) {
      const name = signature(m[1], m[2]);
      const revoke = [...text.matchAll(/revoke execute on function (.*?) from [^;]*;/g)].find((r) =>
        r[1].replace(/\s/g, '').includes(name),
      );
      expect(revoke, `${name} in ${file}`).toBeDefined();
      if (grant >= 0) expect(revoke!.index, `${name} in ${file}`).toBeLessThan(grant);
    }
  }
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

describe('the role check comes first', () => {
  // app.get_home, already pushed, picks the role list from the home name first. It reads
  // nothing before the check (design 0004, section 11).
  const EXCEPTION = 'app.get_home(text)';
  const guarded = Object.entries(FUNCTIONS)
    .filter(([name, roles]) => name.startsWith('app.') && roles.includes('authenticated'))
    .map(([name]) => name)
    .filter((name) => name !== EXCEPTION);

  test.each(guarded)('%s', (name) => {
    const { body } = created.find((f) => f.signature === name)!;
    const [declarations, ...rest] = body.split(/\bbegin\b/);
    expect(declarations).not.toMatch(/\bselect\b/i);
    expect(rest.join('begin').trim()).toMatch(/^(perform|v_me :=) app\.require_role\(/);
  });

  const writing = ['save_service', 'save_addon', 'set_service_active', 'set_addon_active'];

  test.each(writing)('%s: check, lock, check again, and only then read', (name) => {
    const f = named(`app.${name}`);
    const check = "perform app.require_role('super_admin', 'admin');";
    expect(f.options).toMatch(/\bvolatile\b/);
    const start = f.body.split(/\bbegin\b/)[1].trim();
    expect(start.slice(0, 160)).toContain(`${check} perform app.lock_catalogue(); ${check}`);
    expect(start.startsWith(check)).toBe(true);
  });

  test('the lock waits 3 seconds at most, and is not the test run lock', () => {
    const { body } = named('app.lock_catalogue');
    expect(body).toContain("perform set_config('lock_timeout', '3s', true);");
    expect(body).toContain('perform pg_advisory_xact_lock(724012);');
    expect(sql.match(/724012/g)).toHaveLength(1);
    expect(sql).not.toContain('724011');
  });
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

  test('from migration 4 on, each table and its sequence is closed by name in its file', () => {
    const later = texts.slice(3);
    let found = 0;
    for (const { file, sql: text } of later) {
      for (const m of text.matchAll(/create table app\.(\w+) \((.*?)\);/g)) {
        found += 1;
        const [, table, columns] = m;
        const closed = (kind: string, name: string) =>
          new RegExp(
            `revoke all on ${kind} [^;]*\\bapp\\.${name}\\b[^;]* from public, anon, authenticated, service_role;`,
          );
        expect(text, `${table} in ${file}`).toMatch(closed('table', table));
        if (columns.includes('as identity')) {
          expect(text, `${table} in ${file}`).toMatch(closed('sequence', `${table}_id_seq`));
        }
      }
    }
    expect(found).toBe(4);
  });
});

test('the role check is null-safe and future functions start closed', () => {
  expect(sql).toContain('if (v_me.role = any (p_roles)) is not true then');
  expect(sql).toContain('if v_me.is_active is not true then');
  expect(sql).toContain(
    'alter default privileges for role postgres revoke execute on functions from public;',
  );
});

describe('the starting list file', () => {
  test('holds one do block and nothing else', () => {
    expect(startingListProblem(startingListText())).toBeNull();
  });

  test.each([
    ['a statement before', "select 1; do $$ begin null; end $$;"],
    ['a statement after', 'do $$ begin null; end $$; delete from app.services;'],
    ['a second block', 'do $$ begin null; end $$; do $$ begin null; end $$;'],
    ['begin around it', 'begin; do $$ begin null; end $$;'],
    ['commit after it', 'do $$ begin null; end $$; commit;'],
    ['commit inside', 'do $$ begin commit; end $$;'],
    ['rollback inside', 'do $$ begin ROLLBACK; end $$;'],
    ['execute inside', "do $$ begin execute 'x'; end $$;"],
    ['call inside', 'do $$ begin call app.f(); end $$;'],
    ['a tagged text inside', 'do $$ begin perform $a$x$a$; end $$;'],
    ['nothing', '-- only a comment'],
    [
      'a second statement hidden between a comment and the block',
      'do $$ begin null; end --$$; delete from app.services; commit; do $$ begin null; end\n$$;',
    ],
    ['$$ in a comment', '-- $$\ndo $$ begin null; end $$;'],
    ['a backslash', "do $$ begin raise notice E'\\n'; end $$;"],
  ])('the check refuses %s', (_name, text) => {
    expect(startingListProblem(text)).not.toBeNull();
  });

  test('words in comments and quotes do not count', () => {
    const text = "-- commit; isn't a statement\ndo $$ begin raise notice 'call, ''execute'''; end $$;\n";
    expect(startingListProblem(text)).toBeNull();
  });

  test('takes the lock first and adds only what is missing', () => {
    const list = plain(startingListText());
    expect(list).toMatch(/\bbegin perform app\.lock_catalogue\(\);/);
    expect(list).not.toMatch(/\b(update|delete|truncate|alter|drop|grant|create)\b/i);
    expect(list.match(/on conflict do nothing/g)).toHaveLength(2);
  });
});
