// The browser tests are only as good as their stand-in: it must order and refuse as the
// database and Worker do (design 0005, sections 4 and 7).
import type { Route } from '@playwright/test';
import { describe, expect, test } from 'vitest';
import { HoursStandIn, rule } from '../../e2e/standin/hours-data.ts';

const TOO_FAR = 'Choose a date within the next two years.';

async function ask(standIn: HoursStandIn, path: string, body?: object) {
  let status = 200;
  let answer: unknown;
  const route = {
    request: () => ({ method: () => (body ? 'POST' : 'GET'), postDataJSON: () => body }),
    fulfill: async (reply: { status?: number; body?: string; json?: unknown }) => {
      status = reply.status ?? 200;
      answer = reply.body ? JSON.parse(reply.body) : reply.json;
    },
  } as unknown as Route;
  await standIn.handle(route, new URL(path, 'http://localhost'), 'admin@casa-test.invalid');
  return { status, answer: answer as { changes: { id: number }[]; error: { fields?: object } } };
}

const closure = (startsOn: string, endsOn: string | null) => ({
  requestKey: '00000000-0000-4000-8000-000000000000',
  type: 'closed',
  startsOn,
  endsOn,
  startTime: null,
  endTime: null,
  reason: 'Holiday',
});

describe('the opening hours stand-in', () => {
  test('past changes: newest last date first, then first date, then id', async () => {
    const standIn = new HoursStandIn();
    standIn.rules = [
      rule(1, { startsOn: '2026-12-10', endsOn: '2026-12-11' }),
      rule(2, { startsOn: '2026-12-01', endsOn: '2026-12-20' }),
      rule(4, { startsOn: '2026-12-05', endsOn: '2026-12-11' }),
      rule(3, { startsOn: '2026-12-05', endsOn: '2026-12-11' }),
    ];
    const { answer } = await ask(standIn, '/api/admin/hours');
    expect(answer.changes.map((one) => one.id)).toEqual([2, 3, 4, 1]);
  });

  test.each([
    ['2028-12-27', '2028-12-28', { startsOn: TOO_FAR }],
    ['2027-01-01', '2028-12-27', { endsOn: TOO_FAR }],
  ])('a change from %s to %s is refused', async (startsOn, endsOn, fields) => {
    const standIn = new HoursStandIn();
    const { status, answer } = await ask(
      standIn,
      '/api/admin/hours/changes',
      closure(startsOn, endsOn),
    );
    expect(status).toBe(422);
    expect(answer.error.fields).toEqual(fields);
    expect(standIn.rules).toEqual([]);
  });

  test.each(['from=2026-12-25', 'from=2028-12-27', 'from=2027-01-01&to=2028-12-27'])(
    'the part-closure question with %s is refused',
    async (dates) => {
      const path = `/api/admin/hours/part-closure?${dates}&start=16:00&end=18:00`;
      expect((await ask(new HoursStandIn(), path)).status).toBe(400);
    },
  );
});
