// Cloudflare Turnstile without a wrapper library (decision 0003, section 8; screen
// spec section 4). The browser objects are passed in.

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const LOAD_TIMEOUT_MS = 10_000;

export interface TurnstileRenderOptions {
  sitekey: string;
  size: 'flexible' | 'compact';
  retry: 'never';
  'refresh-expired': 'never';
  callback(token: string): void;
  'expired-callback'(): void;
  'timeout-callback'(): void;
  'error-callback'(): boolean;
  'unsupported-callback'(): void;
}

export interface TurnstileApi {
  render(container: unknown, options: TurnstileRenderOptions): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

export type TurnstileStatus =
  /** Also after "Try again". No token. */
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'token'; token: string }
  /** The widget has reset itself. No token. */
  | { status: 'expired' }
  | { status: 'failed' }
  /** Could not load. Offer "Try again", which calls retry(). */
  | { status: 'unavailable' };

interface ScriptElement {
  src: string;
  async: boolean;
  onload: unknown;
  onerror: unknown;
  remove(): void;
}

interface ScriptPage<S extends ScriptElement> {
  createElement(tag: 'script'): S;
  head: { appendChild(script: S): unknown };
}

/** Adds Cloudflare's script on first use only. A failed load can be tried again. */
export function createScriptLoader<S extends ScriptElement>(
  doc: ScriptPage<S>,
  win: { turnstile?: TurnstileApi },
): () => Promise<TurnstileApi> {
  let loading: Promise<TurnstileApi> | null = null;
  return () => {
    // A script given up on may still have arrived later.
    if (win.turnstile) return Promise.resolve(win.turnstile);
    loading ??= new Promise<TurnstileApi>((resolve, reject) => {
      const script = doc.createElement('script');
      const failed = () => {
        clearTimeout(timer);
        script.remove();
        loading = null;
        reject(new Error('The security check could not load.'));
      };
      script.src = SCRIPT_URL;
      script.async = true;
      script.onload = () => {
        if (!win.turnstile) return failed();
        clearTimeout(timer);
        resolve(win.turnstile);
      };
      script.onerror = failed;
      // A stalled script raises neither event, and would block every later try.
      const timer = setTimeout(failed, LOAD_TIMEOUT_MS);
      doc.head.appendChild(script);
    });
    return loading;
  };
}

export interface TurnstileWidget {
  /** A token works once: call this after every submit. */
  reset(): void;
  retry(): void;
  remove(): void;
}

export function mountTurnstile(deps: {
  siteKey: string;
  container: unknown;
  /** Below 340 px page width. */
  narrow: boolean;
  load: () => Promise<TurnstileApi>;
  onStatus: (status: TurnstileStatus) => void;
}): TurnstileWidget {
  let api: TurnstileApi | null = null;
  let widgetId: string | null = null;
  /** Answers belonging to an earlier attempt are ignored. */
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function start() {
    const mine = ++attempt;
    let failures = 0;
    const live = () => mine === attempt;
    const report = (status: TurnstileStatus) => {
      if (live()) deps.onStatus(status);
    };
    const giveUp = () => {
      clearTimeout(timer);
      report({ status: 'unavailable' });
    };
    const startAgain = (status: 'expired' | 'failed') => {
      if (!live()) return;
      report({ status });
      resetWidget();
    };

    report({ status: 'loading' });
    timer = setTimeout(() => {
      giveUp();
      attempt++;
    }, LOAD_TIMEOUT_MS);

    deps
      .load()
      .then((loaded) => {
        if (!live()) return;
        clearTimeout(timer);
        api = loaded;
        widgetId = loaded.render(deps.container, {
          sitekey: deps.siteKey,
          size: deps.narrow ? 'compact' : 'flexible',
          // Resetting is done here, so that it cannot loop.
          retry: 'never',
          'refresh-expired': 'never',
          callback: (token) => {
            failures = 0;
            report({ status: 'token', token });
          },
          'expired-callback': () => startAgain('expired'),
          'timeout-callback': () => startAgain('expired'),
          'error-callback': () => {
            // Once. A second failure in a row needs "Try again".
            if (++failures === 1) startAgain('failed');
            else report({ status: 'unavailable' });
            return true;
          },
          'unsupported-callback': giveUp,
        });
        report({ status: 'ready' });
      })
      .catch(() => {
        if (live()) giveUp();
      });
  }

  function resetWidget() {
    if (widgetId !== null) api?.reset(widgetId);
  }

  function reset() {
    if (widgetId === null) return;
    resetWidget();
    // The old token is used up: say so, or the form would keep it.
    deps.onStatus({ status: 'ready' });
  }

  function remove() {
    attempt++;
    clearTimeout(timer);
    if (widgetId !== null) api?.remove(widgetId);
    widgetId = null;
  }

  start();
  return {
    reset,
    remove,
    retry() {
      remove();
      start();
    },
  };
}
