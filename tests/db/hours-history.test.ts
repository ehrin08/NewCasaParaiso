// The history (R25, AC-34) and trying again after a lost answer (R19, R24, AC-30, AC-32;
// design 0005, sections 4 and 5). Inside transactions that are rolled back.
import { beforeAll, describe, expect, test } from 'vitest';
import { sharedId } from './catalogue.ts';
import {
  call,
  conflict,
  getHours,
  insertRule,
  newChange,
  plus,
  rolledBack,
  storedUsual,
  today,
  tryCall,
} from './hours.ts';
import { useSuite } from './helpers.ts';

const suite = useSuite();

let admin: string;
let owner: string;
let now: string;
beforeAll(async () => {
  admin = await sharedId(suite.db, 'admin');
  owner = await sharedId(suite.db, 'owner');
  now = await today(suite.db);
});

const inside = (work: () => Promise<void>) => rolledBack(suite.db, admin, work);

/** The claims of the next calls. An empty id is the owner login, as in a migration. */
const actAs = (id: string) =>
  suite.db.query("select set_config('request.jwt.claims', $1, true)", [
    id ? JSON.stringify({ sub: id }) : '',
  ]);

const rows = async () =>
  (await suite.db.query('select count(*)::int as n from app.hours_history')).rows[0].n as number;

const history = async (ruleId: number) =>
  (
    await suite.db.query(
      `select action, changed_by, details ->> 'reason' as reason, details ->> 'ends_on' as ends_on
       from app.hours_history where rule_id = $1 order by id`,
      [ruleId],
    )
  ).rows;

const usual = async (opens: string) => {
  const { version, closes, gap } = await storedUsual(suite.db);
  return {
    p_version: version,
    p_opens_at: opens,
    p_closes_at: closes,
    p_turnaround_minutes: gap,
  };
};

describe('one row for each change, with who and when', () => {
  test('a save of the usual hours or the gap', async () => {
    await inside(async () => {
      const before = await rows();
      await call(suite.db, 'save_usual_hours', await usual('14:00'));
      expect(await rows()).toBe(before + 1);
      const { rows: latest } = await suite.db.query(
        `select rule_id, action, changed_by, changed_at = now() as at_once, details
         from app.hours_history order by id desc limit 1`,
      );
      expect(latest[0]).toMatchObject({
        rule_id: null,
        action: 'update',
        changed_by: admin,
        at_once: true,
        details: {
          opens_at: '14:00:00',
          closes_at: '23:00:00',
          turnaround_minutes: 15,
          version: (await storedUsual(suite.db)).version,
        },
      });
    });
  });

  test('a change added, ended and removed, kept after it is gone', async () => {
    await inside(async () => {
      const added = await call(suite.db, 'add_hour_rule', newChange(now, { p_reason: 'Kept' }));
      const id = added.changes[0]!.id;
      // Who added it, in the change itself and in the history's copy of it.
      const { rows: made } = await suite.db.query(
        `select r.created_by, h.details ->> 'created_by' as logged
         from app.operating_hour_rules r
         join app.hours_history h on h.rule_id = r.id and h.action = 'insert'
         where r.id = $1`,
        [id],
      );
      expect(made).toEqual([{ created_by: admin, logged: admin }]);
      await call(suite.db, 'remove_hour_rule', { p_id: id });
      expect(await history(id)).toEqual([
        { action: 'insert', changed_by: admin, reason: 'Kept', ends_on: now },
        { action: 'delete', changed_by: admin, reason: 'Kept', ends_on: now },
      ]);
      const started = await insertRule(suite.db, admin, {
        type: 'closed',
        startsOn: plus(now, -3),
        endsOn: null,
      });
      await call(suite.db, 'end_hour_rule', { p_id: started });
      expect(await history(started)).toMatchObject([
        { action: 'insert', ends_on: null },
        { action: 'update', changed_by: admin, ends_on: plus(now, -1) },
      ]);
    });
  });

  test('the owner login, as in a migration, is recorded without a person', async () => {
    await inside(async () => {
      await actAs('');
      const id = await insertRule(suite.db, admin, {
        type: 'closed',
        startsOn: now,
        endsOn: now,
      });
      expect(await history(id)).toMatchObject([{ action: 'insert', changed_by: null }]);
    });
  });
});

describe('adding again with the same key', () => {
  const sent = () => newChange(plus(now, 10), { p_reason: '  Once  ' });

  test('same person and values: success, one change, no new row', async () => {
    await inside(async () => {
      const args = sent();
      const first = await call(suite.db, 'add_hour_rule', args);
      const count = await rows();
      expect(await call(suite.db, 'add_hour_rule', args)).toEqual(first);
      expect(first.changes).toHaveLength(1);
      expect(await rows()).toBe(count);
    });
  });

  test('a repeat still succeeds once its first date has passed', async () => {
    await inside(async () => {
      // As if it had been added yesterday.
      const args = newChange(plus(now, -1), { p_ends_on: now });
      await suite.db.query(
        `insert into app.operating_hour_rules
           (request_key, type, starts_on, ends_on, reason, created_by)
         values ($1, 'closed', $2, $3, $4, $5)`,
        [args.p_request_key, args.p_starts_on, args.p_ends_on, args.p_reason, admin],
      );
      expect(await tryCall(suite.db, 'add_hour_rule', args)).toBe('allowed');
    });
  });

  test.each([
    ['type', { p_type: 'partial_closure', p_start_time: '16:00', p_end_time: '18:00' }],
    ['first date', { p_starts_on: '2090-01-01' }],
    ['last date', { p_ends_on: null }],
    ['start time', { p_start_time: '16:00' }],
    ['end time', { p_end_time: '18:00' }],
    ['reason', { p_reason: 'Twice' }],
  ])('another %s: already added, and nothing is altered', async (_name, over) => {
    await inside(async () => {
      const args = sent();
      const first = await call(suite.db, 'add_hour_rule', args);
      const count = await rows();
      expect(await tryCall(suite.db, 'add_hour_rule', { ...args, ...over })).toEqual(
        conflict('already_added'),
      );
      expect(await getHours(suite.db)).toEqual(first);
      expect(await rows()).toBe(count);
    });
  });

  test('another person with the same key and values: already added', async () => {
    await inside(async () => {
      const args = sent();
      await call(suite.db, 'add_hour_rule', args);
      await actAs(owner);
      expect(await tryCall(suite.db, 'add_hour_rule', args)).toEqual(conflict('already_added'));
      expect((await getHours(suite.db)).changes).toHaveLength(1);
    });
  });

  test('removed since: no longer as shown, and nothing is added', async () => {
    await inside(async () => {
      const args = sent();
      const { changes } = await call(suite.db, 'add_hour_rule', args);
      await call(suite.db, 'remove_hour_rule', { p_id: changes[0]!.id });
      const count = await rows();
      expect(await tryCall(suite.db, 'add_hour_rule', args)).toEqual(conflict('out_of_date'));
      expect((await getHours(suite.db)).changes).toEqual([]);
      expect(await rows()).toBe(count);
    });
  });

  test('ended since: no longer as shown', async () => {
    await inside(async () => {
      // Added three days ago, then ended today.
      const args = newChange(plus(now, -3), { p_ends_on: plus(now, 3) });
      await suite.db.query(
        `insert into app.operating_hour_rules
           (request_key, type, starts_on, ends_on, reason, created_by)
         values ($1, 'closed', $2, $3, $4, $5)`,
        [args.p_request_key, args.p_starts_on, args.p_ends_on, args.p_reason, admin],
      );
      const { changes } = await getHours(suite.db);
      await call(suite.db, 'end_hour_rule', { p_id: changes[0]!.id });
      expect(await tryCall(suite.db, 'add_hour_rule', args)).toEqual(conflict('out_of_date'));
    });
  });
});

describe.each([
  ['end_hour_rule', -3],
  ['remove_hour_rule', 3],
])('%s again', (name, from) => {
  const prepare = () =>
    insertRule(suite.db, admin, { type: 'closed', startsOn: plus(now, from), endsOn: null });

  test('the same person succeeds, another is told someone changed it', async () => {
    await inside(async () => {
      const id = await prepare();
      const first = await call(suite.db, name, { p_id: id });
      const count = await rows();
      expect(await call(suite.db, name, { p_id: id })).toEqual(first);
      await actAs(owner);
      expect(await tryCall(suite.db, name, { p_id: id })).toEqual(conflict('stale'));
      expect(await rows()).toBe(count);
    });
  });

  test('done by nobody, as by a data fix, counts as someone else', async () => {
    await inside(async () => {
      const id = await prepare();
      await actAs('');
      await suite.db.query(
        name === 'end_hour_rule'
          ? 'update app.operating_hour_rules set ends_on = app.manila_today() - 2 where id = $1'
          : 'delete from app.operating_hour_rules where id = $1',
        [id],
      );
      await actAs(admin);
      expect(await tryCall(suite.db, name, { p_id: id })).toEqual(conflict('stale'));
    });
  });
});

describe('saving the usual hours again', () => {
  test('the same person and values: success, and nothing more is saved', async () => {
    await inside(async () => {
      const args = await usual('14:00');
      const first = await call(suite.db, 'save_usual_hours', args);
      const count = await rows();
      expect(await call(suite.db, 'save_usual_hours', args)).toEqual(first);
      expect(await rows()).toBe(count);
    });
  });

  test('another person, other values, or two saves ago: stale', async () => {
    await inside(async () => {
      const args = await usual('14:00');
      await call(suite.db, 'save_usual_hours', args);
      expect(
        await tryCall(suite.db, 'save_usual_hours', { ...args, p_opens_at: '15:00' }),
      ).toEqual(conflict('stale'));
      await actAs(owner);
      expect(await tryCall(suite.db, 'save_usual_hours', args)).toEqual(conflict('stale'));
      await actAs(admin);
      await call(suite.db, 'save_usual_hours', await usual('14:00'));
      expect(await tryCall(suite.db, 'save_usual_hours', args)).toEqual(conflict('stale'));
    });
  });

  test('the same values saved by someone else meanwhile: stale', async () => {
    await inside(async () => {
      const args = await usual('14:00');
      await actAs(owner);
      await call(suite.db, 'save_usual_hours', args);
      await actAs(admin);
      expect(await tryCall(suite.db, 'save_usual_hours', args)).toEqual(conflict('stale'));
    });
  });
});
