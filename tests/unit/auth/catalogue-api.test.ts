import { describe, expect, test } from 'vitest';
import type { CatalogueAddon, CatalogueService, NewService } from '../../../shared/api.ts';
import { createApiClient } from '../../../src/auth/api.ts';
import { fail, fakeFetch, ok, session, signedInTab } from './fakes.ts';

const service: CatalogueService = {
  id: 7,
  version: 2,
  slug: 'gaia-touch',
  name: 'GAIA TOUCH',
  category: 'massage',
  description: null,
  priceCentavos: 49900,
  priceIsFrom: false,
  durationMinutes: 60,
  earnsCommission: true,
  includesVipRoom: false,
  isActive: true,
  includedAddonIds: [],
};
const addon: CatalogueAddon = {
  id: 3,
  version: 1,
  code: 'ventosa',
  name: 'Ventosa',
  category: 'massage',
  description: null,
  priceCentavos: 20000,
  durationMinutes: 0,
  isActive: true,
};
const fields: NewService = {
  category: 'massage',
  name: 'New one',
  description: null,
  priceCentavos: 64950,
  priceIsFrom: false,
  durationMinutes: 60,
  includesVipRoom: false,
  includedAddonIds: [3],
};
const browserCode = expect.stringMatching(/^B-/);
const unreadable = (status: number) => new Response('<html>', { status });
const refusal = (status: number, code: string, extra: object = {}) =>
  Response.json({ error: { code, message: 'x', reference: '7KQ2M9XA', ...extra } }, { status });

async function setup(...replies: (Response | Error)[]) {
  const tab = await signedInTab();
  const server = fakeFetch(...replies);
  const sent: { method: string; path: string; type: string | null; body: unknown }[] = [];
  const fetch = (input: string, init?: RequestInit) => {
    sent.push({
      method: init?.method ?? 'GET',
      path: input,
      type: new Headers(init?.headers).get('Content-Type'),
      body: init?.body ? JSON.parse(init.body as string) : undefined,
    });
    return server.fetch(input, init);
  };
  const api = createApiClient({ fetch, session: tab.controller });
  return { ...tab, api, server, sent };
}

describe('reading the catalogue', () => {
  test('one GET for both lists', async () => {
    const body = { services: [service], addons: [addon] };
    const { api, sent } = await setup(ok(body));
    expect(await api.getCatalogue()).toEqual({ kind: 'ok', data: body });
    expect(sent).toEqual([
      { method: 'GET', path: '/api/admin/catalogue', type: null, body: undefined },
    ]);
  });

  test.each([
    ['not JSON', unreadable(200)],
    ['no add-ons', ok({ services: [] })],
    ['an item without a price', ok({ services: [{ ...service, priceCentavos: '499' }], addons: [] })],
    ['an add-on without a version', ok({ services: [], addons: [{ ...addon, version: undefined }] })],
  ])('an answer that is %s is an error', async (_name, reply) => {
    const { api } = await setup(reply);
    expect(await api.getCatalogue()).toEqual({ kind: 'internal', reference: browserCode });
  });

  test('a refusal keeps the server code', async () => {
    const { api } = await setup(fail(403, 'forbidden'));
    expect(await api.getCatalogue()).toEqual({ kind: 'forbidden', reference: '7KQ2M9XA' });
  });
});

describe('saving', () => {
  test.each([
    ['addService', 'POST', '/api/admin/services', service, 201],
    ['changeService', 'PUT', '/api/admin/services/7', service, 200],
    ['setServiceActive', 'PUT', '/api/admin/services/7/active', service, 200],
    ['addAddon', 'POST', '/api/admin/addons', addon, 201],
    ['changeAddon', 'PUT', '/api/admin/addons/7', addon, 200],
    ['setAddonActive', 'PUT', '/api/admin/addons/7/active', addon, 200],
  ] as const)('%s sends JSON and returns the saved item', async (name, method, path, item, status) => {
    const { api, sent } = await setup(Response.json(item, { status }));
    const body = { version: 2, isActive: false };
    const save = api[name] as (...args: unknown[]) => Promise<unknown>;
    const args = method === 'POST' ? [body] : [7, body];
    expect(await save(...args)).toEqual({ kind: 'ok', data: item });
    expect(sent).toEqual([{ method, path, type: 'application/json', body }]);
  });

  test('422 gives the wrong fields', async () => {
    const marked = { name: 'Enter a name.' };
    const { api } = await setup(refusal(422, 'invalid', { fields: marked }));
    expect(await api.addService(fields)).toEqual({
      kind: 'invalid',
      fields: marked,
      reference: '7KQ2M9XA',
    });
  });

  test.each(['name_taken', 'stale', 'length_missing'])('409 %s', async (code) => {
    const { api } = await setup(refusal(409, code));
    expect(await api.addService(fields)).toEqual({ kind: code, reference: '7KQ2M9XA' });
  });

  test.each(['addon_in_use', 'addon_unavailable'])('409 %s carries the names', async (code) => {
    const { api } = await setup(refusal(409, code, { names: ['A', 'B'] }));
    expect(await api.addService(fields)).toEqual({
      kind: code,
      names: ['A', 'B'],
      reference: '7KQ2M9XA',
    });
  });

  test.each([
    [400, 'bad_request'],
    [409, 'something_else'],
  ])('%i %s is our own fault: an error', async (status, code) => {
    const { api } = await setup(refusal(status, code));
    expect(await api.addService(fields)).toEqual({ kind: 'internal', reference: '7KQ2M9XA' });
  });

  test('C-39 a lost connection is not sent again', async () => {
    const { api, sent } = await setup(new TypeError('Failed to fetch'));
    expect(await api.addService(fields)).toEqual({ kind: 'unavailable', reference: browserCode });
    expect(sent).toHaveLength(1);
  });

  test('C-39 a success that cannot be read may have saved: not confirmed', async () => {
    const { api, sent } = await setup(unreadable(201));
    expect(await api.addService(fields)).toEqual({ kind: 'unavailable', reference: browserCode });
    expect(sent).toHaveLength(1);
  });

  test('a 401 refreshes once and sends the same save again', async () => {
    const { api, sent } = await setup(
      fail(401, 'unauthenticated'),
      Response.json(service, { status: 201 }),
    );
    expect(await api.addService(fields)).toMatchObject({ kind: 'ok' });
    expect(sent.map((one) => [one.method, one.body])).toEqual([
      ['POST', fields],
      ['POST', fields],
    ]);
  });

  test('a save is never repeated with another person’s token', async () => {
    const { api, auth, sent } = await setup(fail(401, 'unauthenticated'));
    auth.refreshSession = async () => ({
      data: { session: { ...session('access-b'), user: { id: 'b', email: 'b@example.com' } } },
      error: null,
    });
    expect(await api.addService(fields)).toEqual({ kind: 'signed_out', reason: 'ended' });
    expect(sent).toHaveLength(1);
  });

  const personAs = (id: string) => ({
    ...session(`access-${id}`),
    user: { id, email: `${id}@example.com` },
  });
  const late = { kind: 'signed_out', reason: 'ended' };

  /** Signed in as A, as far as this tab knows. */
  async function signedInAsA() {
    const tab = await setup(Response.json(service, { status: 201 }));
    tab.storage.setItem('casa.auth', JSON.stringify(personAs('a')));
    await tab.controller.check();
    return tab;
  }

  test('nothing is sent when another person signs in while the token is fetched', async () => {
    const { api, auth, storage, sent } = await signedInAsA();
    auth.getSession = async () => {
      storage.setItem('casa.auth', JSON.stringify(personAs('b')));
      return { data: { session: personAs('b') }, error: null };
    };
    expect(await api.addService(fields)).toEqual(late);
    expect(sent).toEqual([]);
  });

  test('nothing is sent with a stored session this tab has not heard of', async () => {
    const { api, shared, sent, controller } = await signedInAsA();
    // Written by another tab, and its storage event has not arrived.
    shared.values.set('casa.auth', JSON.stringify(personAs('b')));
    expect(await api.addService(fields)).toEqual(late);
    expect(sent).toEqual([]);
    expect(controller.getState()).toEqual({ status: 'signed_in', userId: 'b' });
  });

  test('a switched-off account is signed out', async () => {
    const { api, shared } = await setup(fail(403, 'account_inactive'));
    expect(await api.addService(fields)).toEqual({ kind: 'signed_out', reason: 'inactive' });
    expect(shared.values.has('casa.auth')).toBe(false);
  });
});
