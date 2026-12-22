import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { attachBrowserEvents } from '../../../src/auth/browser.ts';

function setup() {
  const calls: string[] = [];
  const session = {
    recordActivity: async () => void calls.push('activity'),
    tick: async () => void calls.push('tick'),
    onStorage: (key: string | null, value: string | null) => void calls.push(`${key}=${value}`),
  };
  const win = new EventTarget();
  const doc = new EventTarget();
  const detach = attachBrowserEvents(session, win, doc);
  return { calls, win, doc, detach };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('browser events', () => {
  test.each(['click', 'keydown', 'touchstart', 'scroll', 'popstate'])('%s is activity', (name) => {
    const { calls, win } = setup();
    win.dispatchEvent(new Event(name));
    expect(calls).toEqual(['activity']);
  });

  test.each(['focus', 'pageshow'])('%s runs the check, and is not activity', (name) => {
    const { calls, win } = setup();
    win.dispatchEvent(new Event(name));
    expect(calls).toEqual(['tick']);
  });

  test('coming back to the tab runs the check', () => {
    const { calls, doc } = setup();
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(calls).toEqual(['tick']);
  });

  test('checks every 15 seconds', () => {
    const { calls } = setup();
    vi.advanceTimersByTime(45_000);
    expect(calls).toEqual(['tick', 'tick', 'tick']);
  });

  test('passes storage changes from other tabs on', () => {
    const { calls, win } = setup();
    win.dispatchEvent(Object.assign(new Event('storage'), { key: 'casa.auth', newValue: null }));
    expect(calls).toEqual(['casa.auth=null']);
  });

  test('detaching stops everything', () => {
    const { calls, win, doc, detach } = setup();
    detach();
    win.dispatchEvent(new Event('click'));
    doc.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(60_000);
    expect(calls).toEqual([]);
  });
});
