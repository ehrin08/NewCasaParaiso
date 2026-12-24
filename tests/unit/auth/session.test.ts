import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { describe, expect, test } from 'vitest';
import { Clock, MINUTE, openTab, session, SharedStorage, signedInTab } from './fakes.ts';

const signedOut = (notice: string | null = null, checkEmail: string | null = null) => ({
  status: 'signed_out',
  notice,
  checkEmail,
});

describe('start-up', () => {
  test('is loading until started', () => {
    expect(openTab().controller.getState()).toEqual({ status: 'loading' });
  });

  test('with no session: signed out, no notice', () => {
    const { controller } = openTab();
    controller.start();
    expect(controller.getState()).toEqual(signedOut());
  });

  test('with a recent session: signed in, and the idle check comes before anything else', () => {
    const tab = openTab();
    tab.shared.values.set('casa.auth', JSON.stringify(session()));
    tab.shared.values.set('casa.lastActivity', String(tab.clock.now() - 119 * MINUTE));
    tab.controller.start();
    expect(tab.controller.getState()).toEqual({ status: 'signed_in' });
  });

  test.each([
    ['closed or asleep for over 120 minutes', -121 * MINUTE],
    ['a time in the future', 2 * MINUTE],
    ['no time at all', null],
  ])('%s: signed out at once, never shown as signed in', async (_name, offset) => {
    const tab = openTab();
    tab.shared.values.set('casa.auth', JSON.stringify(session()));
    if (offset !== null) {
      tab.shared.values.set('casa.lastActivity', String(tab.clock.now() + offset));
    }
    const seen: string[] = [];
    tab.controller.subscribe(() => seen.push(tab.controller.getState().status));
    tab.controller.start();
    expect(tab.controller.getState()).toEqual(signedOut('inactivity'));
    // Sign-out was asked for before the library was given a chance to refresh.
    expect(tab.auth.calls.indexOf('revoke access-1')).toBeLessThan(
      tab.auth.calls.indexOf('subscribe'),
    );
    await tab.controller.check();
    expect(seen).not.toContain('signed_in');
    expect(tab.shared.values.has('casa.auth')).toBe(false);
    expect(tab.auth.calls).not.toContain('refreshSession');
    expect(tab.auth.calls).not.toContain('getSession');
  });
});

describe('handing a session to the main client', () => {
  test('stores casa.lastActivity first', async () => {
    const tab = openTab();
    tab.controller.start();
    expect(await tab.controller.handOver(session())).toBeNull();
    expect(tab.shared.log).toEqual(['set casa.lastActivity', 'set casa.auth']);
    expect(tab.controller.getState()).toEqual({ status: 'signed_in' });
  });

  test('gives back the error when the main client refuses it', async () => {
    const tab = openTab();
    tab.controller.start();
    tab.auth.setSessionError = new AuthRetryableFetchError('offline', 0);
    expect(await tab.controller.handOver(session())).toBe(tab.auth.setSessionError);
    expect(tab.controller.getState()).toEqual(signedOut());
  });
});

describe('activity', () => {
  test('is written at most every 15 seconds', async () => {
    const { controller, shared, clock } = await signedInTab();
    const first = shared.values.get('casa.lastActivity');
    clock.advance(14_000);
    await controller.recordActivity();
    expect(shared.values.get('casa.lastActivity')).toBe(first);
    clock.advance(1_000);
    await controller.recordActivity();
    expect(shared.values.get('casa.lastActivity')).toBe(String(clock.now()));
  });

  test('before 120 minutes restarts the count', async () => {
    const { controller, clock } = await signedInTab();
    clock.advance(119 * MINUTE);
    await controller.recordActivity();
    clock.advance(119 * MINUTE);
    expect(await controller.check()).toBe('active');
  });

  test('checks before recording: the first click after sleep does not revive the session', async () => {
    const { controller, shared, clock } = await signedInTab();
    clock.advance(121 * MINUTE);
    await controller.recordActivity();
    expect(controller.getState()).toEqual(signedOut('inactivity'));
    expect(shared.values.has('casa.auth')).toBe(false);
    expect(shared.values.get('casa.lastActivity')).not.toBe(String(clock.now()));
  });

  test('writes nothing when signed out', async () => {
    const { controller, shared } = openTab();
    controller.start();
    await controller.recordActivity();
    expect(shared.log).toEqual([]);
  });
});

describe('expiring', () => {
  test('signs out this browser only', async () => {
    const { controller, auth, clock } = await signedInTab();
    clock.advance(120 * MINUTE);
    expect(await controller.check()).toBe('expired');
    expect(auth.calls).toContain('revoke access-1');
  });

  test('removes the stored session even when the server cannot be told', async () => {
    const { controller, auth, shared, clock } = await signedInTab();
    auth.revokeFails = true;
    clock.advance(120 * MINUTE);
    await controller.check();
    expect(shared.values.has('casa.auth')).toBe(false);
    expect(controller.getState()).toEqual(signedOut('inactivity'));
  });

  test('the reason is not left in storage, so a reload does not show it again', async () => {
    const { controller, shared, clock } = await signedInTab();
    clock.advance(120 * MINUTE);
    await controller.check();
    expect(shared.values.has('casa.signOutReason')).toBe(false);
    controller.dismissNotice();
    expect(controller.getState()).toEqual(signedOut());
  });

  test('asking for a token after 120 minutes gives none and does not refresh', async () => {
    const { controller, auth, clock } = await signedInTab();
    clock.advance(120 * MINUTE);
    expect(await controller.getToken()).toEqual({ kind: 'signed_out', reason: 'inactivity' });
    expect(await controller.refresh()).toEqual({ kind: 'none' });
    expect(auth.calls).not.toContain('getSession');
    expect(auth.calls).not.toContain('refreshSession');
  });

  test('the regular tick expires an idle session and does not count as activity', async () => {
    const { controller, shared, clock } = await signedInTab();
    const first = shared.values.get('casa.lastActivity');
    clock.advance(60 * MINUTE);
    await controller.tick();
    expect(shared.values.get('casa.lastActivity')).toBe(first);
    clock.advance(60 * MINUTE);
    await controller.tick();
    expect(controller.getState()).toEqual(signedOut('inactivity'));
  });
});

describe('two tabs', () => {
  async function twoTabs() {
    const shared = new SharedStorage();
    const clock = new Clock();
    const a = await signedInTab(shared, clock);
    const b = openTab(shared, clock);
    b.controller.start();
    return { a, b, shared, clock };
  }

  test('an idle tab does not sign out an active one', async () => {
    const { a, b, clock } = await twoTabs();
    clock.advance(100 * MINUTE);
    await a.controller.recordActivity();
    clock.advance(100 * MINUTE);
    await b.controller.tick();
    expect(b.controller.getState()).toEqual({ status: 'signed_in' });
    expect(b.auth.calls).not.toContain('revoke access-1');
  });

  test('inactivity in one tab signs out the other with the same notice', async () => {
    const { a, b, clock } = await twoTabs();
    clock.advance(120 * MINUTE);
    await a.controller.check();
    expect(b.controller.getState()).toEqual(signedOut('inactivity'));
  });

  test('a button sign-out reaches the other tab, without a notice', async () => {
    const { a, b } = await twoTabs();
    await a.controller.signOut();
    expect(a.controller.getState()).toEqual(signedOut());
    expect(b.controller.getState()).toEqual(signedOut());
  });

  test('a tab that missed the event finds no session at its next action', async () => {
    const { b, shared } = await twoTabs();
    shared.values.delete('casa.auth');
    expect(await b.controller.getToken()).toEqual({ kind: 'none' });
    expect(b.controller.getState()).toEqual(signedOut());
  });

  test('signing in in one tab signs in the other', async () => {
    const shared = new SharedStorage();
    const b = openTab(shared);
    b.controller.start();
    await signedInTab(shared, b.clock);
    expect(b.controller.getState()).toEqual({ status: 'signed_in' });
  });

  test('a reason that arrives after the session is gone is still shown', async () => {
    const { b, shared } = await twoTabs();
    shared.values.delete('casa.auth');
    await b.controller.check();
    b.controller.onStorage('casa.signOutReason', 'inactive');
    expect(b.controller.getState()).toEqual(signedOut('inactive'));
  });
});

describe('tokens', () => {
  test('gives the access token and the email', async () => {
    const { controller } = await signedInTab();
    expect(await controller.getToken()).toEqual({
      kind: 'token',
      token: 'access-1',
      email: 'ana@example.com',
    });
  });

  test('refresh gives the new token', async () => {
    const { controller } = await signedInTab();
    expect(await controller.refresh()).toMatchObject({ kind: 'token', token: 'access-2' });
  });

  test.each([
    ['network', new AuthRetryableFetchError('offline', 0), 'unavailable'],
    ['server error', new AuthRetryableFetchError('oops', 500), 'unavailable'],
  ])('a refresh that fails on %s keeps the person signed in', async (_name, error, kind) => {
    const { controller, auth, shared } = await signedInTab();
    auth.refreshResult = { session: null, error };
    expect(await controller.refresh()).toEqual({ kind });
    expect(shared.values.has('casa.auth')).toBe(true);
    expect(controller.getState()).toEqual({ status: 'signed_in' });
  });

  test.each(['refresh', 'getToken'] as const)('a refused %s ends the session', async (method) => {
    const { controller, auth, shared } = await signedInTab();
    const refused = { session: null, error: new AuthApiError('x', 400, 'refresh_token_not_found') };
    auth.refreshResult = refused;
    auth.getSessionResult = refused;
    expect(await controller[method]()).toEqual({ kind: 'signed_out', reason: 'ended' });
    expect(shared.values.has('casa.auth')).toBe(false);
    expect(controller.getState()).toEqual(signedOut('ended'));
  });

  test('the regular tick refreshes through the library, after the idle check', async () => {
    const { controller, auth } = await signedInTab();
    auth.calls.length = 0;
    await controller.tick();
    expect(auth.calls).toEqual(['getSession']);
  });
});

describe('ending a session for a server answer', () => {
  test('keeps the email in memory for Check your email, until dismissed', async () => {
    const { controller, shared } = await signedInTab();
    await controller.end(null, 'ana@example.com');
    expect(controller.getState()).toEqual(signedOut(null, 'ana@example.com'));
    expect(shared.values.has('casa.auth')).toBe(false);
    controller.dismissNotice();
    expect(controller.getState()).toEqual(signedOut());
  });

  test('can set the inactive notice when nothing is stored', async () => {
    const { controller, auth } = openTab();
    controller.start();
    await controller.end('inactive');
    expect(controller.getState()).toEqual(signedOut('inactive'));
    expect(auth.calls).not.toContain('revoke access-1');
  });
});

test('stop removes the library listener', async () => {
  const { controller, shared } = openTab();
  const stop = controller.start();
  stop();
  shared.values.set('casa.auth', JSON.stringify(session()));
  expect(controller.getState()).toEqual(signedOut());
});

test('when the library itself removes a refused session, other tabs still hear why', async () => {
  const shared = new SharedStorage();
  const a = await signedInTab(shared);
  const b = openTab(shared, a.clock);
  b.controller.start();
  const refused = new AuthApiError('x', 400, 'refresh_token_not_found');
  a.auth.getSession = async () => {
    a.storage.removeItem('casa.auth');
    return { data: { session: null }, error: refused };
  };
  await a.controller.tick();
  expect(a.controller.getState()).toEqual(signedOut('ended'));
  expect(b.controller.getState()).toEqual(signedOut('ended'));
});

test('a click in a tab that missed the sign-out event shows it signed out', async () => {
  const { controller, shared } = await signedInTab();
  shared.values.delete('casa.auth');
  await controller.recordActivity();
  expect(controller.getState()).toEqual(signedOut());
});

test('the reason heard from another tab is the reason reported', async () => {
  const { controller, auth } = await signedInTab();
  auth.getSession = async () => {
    controller.onStorage('casa.signOutReason', 'inactive');
    return { data: { session: null }, error: null };
  };
  expect(await controller.getToken()).toEqual({ kind: 'signed_out', reason: 'inactive' });
});

test('a stored session that has been idle is not shown as signed in (finding 5)', () => {
  const tab = openTab();
  tab.controller.start();
  tab.shared.values.set('casa.auth', JSON.stringify(session()));
  tab.shared.values.set('casa.lastActivity', String(tab.clock.now() - 121 * MINUTE));
  tab.controller.onStorage('casa.auth', 'x');
  expect(tab.controller.getState()).toEqual(signedOut());
});

test('a refusal about an old session leaves a new one alone (finding 4)', async () => {
  const { controller, auth, shared } = await signedInTab();
  auth.refreshSession = async () => {
    shared.values.set('casa.auth', JSON.stringify(session('other-tab')));
    return { data: { session: null }, error: new AuthApiError('x', 400, 'session_expired') };
  };
  expect(await controller.refresh()).toMatchObject({ kind: 'token', token: 'other-tab' });
  expect(shared.values.has('casa.auth')).toBe(true);
});

describe('whose session it is', () => {
  const storedAs = (id: string, token = `access-${id}`) =>
    JSON.stringify({ ...session(token), user: { id, email: `${id}@example.com` } });

  async function tabOf(id: string) {
    const shared = new SharedStorage();
    const clock = new Clock();
    shared.values.set('casa.auth', storedAs(id));
    shared.values.set('casa.lastActivity', String(clock.now()));
    const a = openTab(shared, clock);
    const b = openTab(shared, clock);
    a.controller.start();
    b.controller.start();
    let told = 0;
    a.controller.subscribe(() => told++);
    return { a, b, told: () => told };
  }

  test('the signed-in state carries the stored user id', async () => {
    const { a } = await tabOf('a');
    expect(a.controller.getState()).toEqual({ status: 'signed_in', userId: 'a' });
  });

  test('another tab replacing one person with another tells the listeners', async () => {
    const { a, b, told } = await tabOf('a');
    b.storage.setItem('casa.auth', storedAs('b'));
    expect(a.controller.getState()).toEqual({ status: 'signed_in', userId: 'b' });
    expect(told()).toBe(1);
  });

  test('a token refresh tells nobody', async () => {
    const { a, b, told } = await tabOf('a');
    b.storage.setItem('casa.auth', storedAs('a', 'access-a2'));
    await a.controller.tick();
    expect(told()).toBe(0);
  });

  test.each(['{not json', 'null', '{}'])('an unreadable stored session %j is safe', async (raw) => {
    const { a, b } = await tabOf('a');
    b.storage.setItem('casa.auth', raw);
    expect(a.controller.getState()).toEqual({ status: 'signed_in' });
  });
});

describe('a browser that will not store', () => {
  test('a failed hand-over leaves a session another tab has just stored', async () => {
    const shared = new SharedStorage();
    const one = openTab(shared);
    const two = openTab(shared, one.clock);
    one.controller.start();
    two.controller.start();
    one.auth.setSession = async () => {
      await two.controller.handOver(session('access-c'));
      throw new Error('quota');
    };
    await expect(one.controller.handOver(session('access-b'))).rejects.toThrow('quota');
    expect(shared.values.get('casa.auth')).toBe(JSON.stringify(session('access-c')));
    expect(one.controller.getState()).toEqual({ status: 'signed_in' });
  });

  test('a hand-over that throws part-way leaves no session', async () => {
    const tab = openTab();
    tab.controller.start();
    tab.auth.setSession = async () => {
      tab.storage.setItem('casa.auth', JSON.stringify(session()));
      throw new Error('quota');
    };
    await expect(tab.controller.handOver(session())).rejects.toThrow('quota');
    expect(tab.shared.values.has('casa.auth')).toBe(false);
    expect(tab.controller.getState()).toEqual(signedOut());
  });
});

describe('handing over a session in place of another', () => {
  const sessionOf = (token: string, id: string) => ({ ...session(token), user: { id } });
  async function holding(id: string) {
    const tab = openTab();
    tab.controller.start();
    tab.shared.values.set('casa.lastActivity', String(tab.clock.now()));
    tab.shared.values.set('casa.auth', JSON.stringify(sessionOf('old', id)));
    await tab.controller.check();
    return tab;
  }
  const revoked = (tab: Awaited<ReturnType<typeof holding>>) =>
    tab.auth.calls.filter((call) => call.startsWith('revoke'));

  test("another person's session is revoked, and nobody is signed out here", async () => {
    const tab = await holding('id-ben');
    expect(await tab.controller.handOver(sessionOf('new', 'id-ana'))).toBeNull();
    expect(revoked(tab)).toEqual(['revoke old']);
    expect(tab.controller.getState()).toMatchObject({ status: 'signed_in' });
    expect(tab.shared.log).not.toContain('set casa.signOutReason');
    expect(tab.shared.log).not.toContain('remove casa.auth');
  });

  test("the same person's session is never revoked", async () => {
    const tab = await holding('id-ana');
    await tab.controller.handOver(sessionOf('new', 'id-ana'));
    expect(revoked(tab)).toEqual([]);
  });

  test('a hand-over that fails revokes nothing', async () => {
    const tab = await holding('id-ben');
    tab.auth.setSessionError = new Error('no');
    expect(await tab.controller.handOver(sessionOf('new', 'id-ana'))).not.toBeNull();
    expect(revoked(tab)).toEqual([]);
  });

  test('a revocation that fails changes nothing', async () => {
    const tab = await holding('id-ben');
    tab.auth.revokeFails = true;
    expect(await tab.controller.handOver(sessionOf('new', 'id-ana'))).toBeNull();
  });
});
