import { describe, expect, test } from 'vitest';
import type { NewDatedChange, OpeningDays, OpeningHours } from '../../../shared/api.ts';
import { createApiClient } from '../../../src/auth/api.ts';
import { fakeFetch, ok, signedInTab } from './fakes.ts';

const hours: OpeningHours = {
  today: '2026-12-26',
  lastDate: '2028-12-26',
  usual: { version: 1, opensAt: '13:00', closesAt: '23:00', cleaningGapMinutes: 15 },
  changes: [
    {
      id: 4,
      type: 'closed',
      startsOn: '2027-01-01',
      endsOn: null,
      startTime: null,
      endTime: null,
      reason: 'New Year',
      action: 'remove',
    },
  ],
};
const days: OpeningDays = {
  today: '2026-12-26',
  days: [{ date: '2026-12-26', state: 'open', open: [{ from: '13:00', to: '23:00' }], reasons: [] }],
};
const added: NewDatedChange = {
  requestKey: '00000000-0000-4000-8000-000000000000',
  type: 'closed',
  startsOn: '2027-01-01',
  endsOn: '2027-01-01',
  startTime: null,
  endTime: null,
  reason: 'New Year',
};
const browserCode = expect.stringMatching(/^B-/);
const refusal = (status: number, code: string, extra: object = {}) =>
  Response.json({ error: { code, message: 'x', reference: '7KQ2M9XA', ...extra } }, { status });

async function setup(...replies: (Response | Error)[]) {
  const tab = await signedInTab();
  const server = fakeFetch(...replies);
  const sent: { method: string; path: string; body: unknown }[] = [];
  const fetch = (input: string, init?: RequestInit) => {
    sent.push({
      method: init?.method ?? 'GET',
      path: input,
      body: init?.body ? JSON.parse(init.body as string) : undefined,
    });
    return server.fetch(input, init);
  };
  return { api: createApiClient({ fetch, session: tab.controller }), sent };
}

describe('reading opening hours', () => {
  test.each([
    ['getOpeningHours', [], '/api/admin/hours', hours],
    ['getOpeningDays', ['2027-01'], '/api/admin/hours/days?month=2027-01', days],
    [
      'checkPartClosure',
      [{ from: '2027-01-01', to: '2027-01-03', start: '16:00', end: '18:00' }],
      '/api/admin/hours/part-closure?from=2027-01-01&to=2027-01-03&start=16%3A00&end=18%3A00',
      { closesOpenTime: false },
    ],
    [
      'checkPartClosure',
      [{ from: '2027-01-01', to: null, start: '16:00', end: '24:00' }],
      '/api/admin/hours/part-closure?from=2027-01-01&start=16%3A00&end=24%3A00',
      { closesOpenTime: true },
    ],
  ] as const)('%s asks %j', async (name, args, path, body) => {
    const { api, sent } = await setup(ok(body));
    const ask = api[name] as (...a: unknown[]) => Promise<unknown>;
    expect(await ask(...args)).toEqual({ kind: 'ok', data: body });
    expect(sent).toEqual([{ method: 'GET', path, body: undefined }]);
  });

  test.each([
    ['no usual hours', 'getOpeningHours', { today: hours.today, changes: [] }],
    ['a change with no dates', 'getOpeningHours', { ...hours, changes: [{ id: 1 }] }],
    ['a day with no times', 'getOpeningDays', { today: days.today, days: [{ date: 'x' }] }],
    ['no answer either way', 'checkPartClosure', {}],
  ] as const)('an answer with %s is an error, never an empty list', async (_name, name, body) => {
    const { api } = await setup(ok(body));
    const ask = api[name] as (...a: unknown[]) => Promise<unknown>;
    const arg = name === 'getOpeningDays' ? '2027-01' : { from: 'a', to: null, start: 'b', end: 'c' };
    expect(await ask(arg)).toEqual({ kind: 'internal', reference: browserCode });
  });
});

describe('saving opening hours', () => {
  test.each([
    ['saveUsualHours', [hours.usual], 'PUT', '/api/admin/hours/usual', hours.usual, 200],
    ['addDatedChange', [added], 'POST', '/api/admin/hours/changes', added, 201],
    ['endDatedChange', [4], 'POST', '/api/admin/hours/changes/4/end', {}, 200],
    ['removeDatedChange', [4], 'POST', '/api/admin/hours/changes/4/remove', {}, 200],
  ] as const)('%s returns the whole of the hours', async (name, args, method, path, body, status) => {
    const { api, sent } = await setup(Response.json(hours, { status }));
    const save = api[name] as (...a: unknown[]) => Promise<unknown>;
    expect(await save(...args)).toEqual({ kind: 'ok', data: hours });
    expect(sent).toEqual([{ method, path, body }]);
  });

  test('422 gives the wrong fields', async () => {
    const marked = { startsOn: 'Choose today or a later date.' };
    const { api } = await setup(refusal(422, 'invalid', { fields: marked }));
    expect(await api.addDatedChange(added)).toEqual({
      kind: 'invalid',
      fields: marked,
      reference: '7KQ2M9XA',
    });
  });

  test.each(['stale', 'out_of_date', 'hours_overlap', 'already_added'])('409 %s', async (code) => {
    const { api } = await setup(refusal(409, code));
    expect(await api.removeDatedChange(4)).toEqual({ kind: code, reference: '7KQ2M9XA' });
  });

  test('a catalogue refusal means nothing here, and an hours one nothing there', async () => {
    const one = await setup(refusal(409, 'name_taken'));
    expect(await one.api.addDatedChange(added)).toMatchObject({ kind: 'internal' });
    const two = await setup(refusal(409, 'hours_overlap'));
    expect(await two.api.setServiceActive(1, { version: 1, isActive: true })).toMatchObject({
      kind: 'internal',
    });
  });

  test('AC-32 a lost connection is not sent again', async () => {
    const { api, sent } = await setup(new TypeError('Failed to fetch'));
    expect(await api.addDatedChange(added)).toEqual({ kind: 'unavailable', reference: browserCode });
    expect(sent).toHaveLength(1);
  });
});
