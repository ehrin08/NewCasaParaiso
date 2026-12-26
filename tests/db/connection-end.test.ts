// What the other tests' safety rests on (scripts/lib/suite-connections.ts): ending a
// connection with a transaction open rolls it back, through Supabase's pooler too.
import { setTimeout as wait } from 'node:timers/promises';
import { expect, test } from 'vitest';
import { connect } from '../../scripts/lib/db.ts';
import { useSuite } from './helpers.ts';

const suite = useSuite();

// Not the run lock (724011), the catalogue lock (724012) or the hours lock (724013).
const PROBE = 724_019;

test('a connection ended inside a transaction commits nothing and keeps no lock', async () => {
  const name = suite.itemName('Dropped');
  const code = name.split(' ')[0];
  const other = await connect();
  try {
    await other.query('begin');
    await other.query('select pg_advisory_xact_lock($1)', [PROBE]);
    await other.query(
      "insert into app.addons (code, name, category, price) values ($1, $2, 'massage', 1)",
      [code, name],
    );
  } finally {
    await other.end();
  }

  let free = false;
  for (let attempt = 0; attempt < 100 && !free; attempt += 1) {
    // Outside a transaction, so the lock is let go again at once.
    const { rows } = await suite.db.query('select pg_try_advisory_xact_lock($1) as free', [PROBE]);
    free = rows[0].free === true;
    if (!free) await wait(100);
  }
  expect(free).toBe(true);
  const { rows } = await suite.db.query('select 1 from app.addons where code = $1', [code]);
  expect(rows).toEqual([]);
});
