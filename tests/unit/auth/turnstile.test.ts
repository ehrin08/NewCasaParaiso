import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  createScriptLoader,
  mountTurnstile,
  type TurnstileApi,
  type TurnstileRenderOptions,
  type TurnstileStatus,
} from '../../../src/auth/turnstile.ts';
import { Turnstile } from '../../../src/auth/Turnstile.tsx';

class FakeScript {
  src = '';
  async = false;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  removed = false;
  remove() {
    this.removed = true;
  }
}

function fakePage() {
  const scripts: FakeScript[] = [];
  const win: { turnstile?: TurnstileApi } = {};
  const doc = {
    createElement: () => new FakeScript(),
    head: { appendChild: (s: FakeScript) => void scripts.push(s) },
  };
  return { scripts, win, doc };
}

function fakeApi() {
  const calls: string[] = [];
  let options!: TurnstileRenderOptions;
  const api: TurnstileApi = {
    render: (_container, o) => {
      options = o;
      calls.push('render');
      return 'w1';
    },
    reset: (id) => void calls.push(`reset ${id}`),
    remove: (id) => void calls.push(`remove ${id}`),
  };
  return { api, calls, options: () => options };
}

describe('loading the script', () => {
  test('nothing is loaded until asked, then once, with explicit rendering', async () => {
    const page = fakePage();
    const load = createScriptLoader(page.doc, page.win);
    expect(page.scripts).toHaveLength(0);
    const first = load();
    const second = load();
    expect(page.scripts.map((s) => s.src)).toEqual([
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
    ]);
    page.win.turnstile = fakeApi().api;
    page.scripts[0]!.onload!();
    expect(await first).toBe(page.win.turnstile);
    expect(await second).toBe(page.win.turnstile);
  });

  test('after a failure the script is removed and can be loaded again', async () => {
    const page = fakePage();
    const load = createScriptLoader(page.doc, page.win);
    const first = load();
    page.scripts[0]!.onerror!();
    await expect(first).rejects.toThrow();
    expect(page.scripts[0]!.removed).toBe(true);
    void load();
    expect(page.scripts).toHaveLength(2);
  });
});

describe('the widget', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function mounted(load?: () => Promise<TurnstileApi>, narrow = false) {
    const fake = fakeApi();
    const seen: TurnstileStatus[] = [];
    const widget = mountTurnstile({
      siteKey: 'site',
      container: {},
      narrow,
      load: load ?? (async () => fake.api),
      onStatus: (status) => seen.push(status),
    });
    await vi.advanceTimersByTimeAsync(0);
    return { ...fake, seen, widget };
  }

  test('renders explicitly and reports loading, ready, token', async () => {
    const t = await mounted();
    expect(t.options()).toMatchObject({ sitekey: 'site', size: 'flexible' });
    t.options().callback('abc');
    expect(t.seen).toEqual([
      { status: 'loading' },
      { status: 'ready' },
      { status: 'token', token: 'abc' },
    ]);
  });

  test('is compact on a narrow page', async () => {
    const t = await mounted(undefined, true);
    expect(t.options().size).toBe('compact');
  });

  test('expired: reports it and resets', async () => {
    const t = await mounted();
    t.options()['expired-callback']();
    expect(t.seen.at(-1)).toEqual({ status: 'expired' });
    expect(t.calls).toContain('reset w1');
  });

  test('failed: resets once, and a second failure in a row is "could not load"', async () => {
    const t = await mounted();
    t.options()['error-callback']();
    expect(t.seen.at(-1)).toEqual({ status: 'failed' });
    t.options()['error-callback']();
    expect(t.seen.at(-1)).toEqual({ status: 'unavailable' });
    expect(t.calls.filter((c) => c === 'reset w1')).toHaveLength(1);
  });

  test('could not load: the script fails', async () => {
    const t = await mounted(async () => {
      throw new Error('blocked');
    });
    expect(t.seen.at(-1)).toEqual({ status: 'unavailable' });
  });

  test('could not load: no answer in 10 seconds, and a late answer is ignored', async () => {
    let answer!: (api: TurnstileApi) => void;
    const t = await mounted(() => new Promise((resolve) => (answer = resolve)));
    await vi.advanceTimersByTimeAsync(9_999);
    expect(t.seen.at(-1)).toEqual({ status: 'loading' });
    await vi.advanceTimersByTimeAsync(1);
    expect(t.seen.at(-1)).toEqual({ status: 'unavailable' });
    answer(fakeApi().api);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.seen.at(-1)).toEqual({ status: 'unavailable' });
  });

  test('reset() says there is no token any more (finding 9)', async () => {
    const t = await mounted();
    t.options().callback('used');
    t.widget.reset();
    expect(t.seen.at(-1)).toEqual({ status: 'ready' });
  });

  test('"Try again" works after the script stalled', async () => {
    const page = fakePage();
    const seen: TurnstileStatus[] = [];
    const widget = mountTurnstile({
      siteKey: 'site',
      container: {},
      narrow: false,
      load: createScriptLoader(page.doc, page.win),
      onStatus: (status) => seen.push(status),
    });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(seen.at(-1)).toEqual({ status: 'unavailable' });
    widget.retry();
    expect(page.scripts).toHaveLength(2);
    expect(page.scripts[0]!.removed).toBe(true);
    page.win.turnstile = fakeApi().api;
    page.scripts[1]!.onload!();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen.at(-1)).toEqual({ status: 'ready' });
  });

  test('reset, retry and remove', async () => {
    const t = await mounted();
    t.widget.reset();
    t.widget.retry();
    await vi.advanceTimersByTimeAsync(0);
    t.widget.remove();
    expect(t.calls).toEqual(['render', 'reset w1', 'remove w1', 'render', 'remove w1']);
    t.options().callback('late');
    expect(t.seen.at(-1)).toEqual({ status: 'ready' });
  });
});

describe('the component', () => {
  const render = (siteKey: string | null) =>
    renderToStaticMarkup(createElement(Turnstile, { siteKey, onChange: () => {} }));

  test('renders nothing with no site key', () => {
    expect(render(null)).toBe('');
  });

  test('renders a named group with no inline style or script', () => {
    const html = render('site');
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Security check"');
    expect(html).not.toMatch(/style=|<script/);
  });
});
