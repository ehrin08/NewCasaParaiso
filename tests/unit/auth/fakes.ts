// Stand-ins for the browser and for Supabase's main client. Not a test file.
import type { AuthSession, MainAuth, TemporaryAuth } from '../../../src/auth/clients.ts';
import { createSessionController, type SessionController } from '../../../src/auth/session.ts';

export const MINUTE = 60_000;

export function session(token = 'access-1', email = 'ana@example.com'): AuthSession {
  return { access_token: token, refresh_token: `refresh-${token}`, user: { email } };
}

export class Clock {
  time = 1_800_000_000_000;
  now = () => this.time;
  advance(ms: number) {
    this.time += ms;
  }
}

type StorageListener = (key: string, newValue: string | null) => void;

/** One browser's local storage. A write in one tab is heard by the others only. */
export class SharedStorage {
  values = new Map<string, string>();
  log: string[] = [];
  private listeners: { tab: object; listener: StorageListener }[] = [];

  forTab(tab: object, listener?: StorageListener) {
    if (listener) this.listeners.push({ tab, listener });
    const tell = (key: string, value: string | null) => {
      for (const other of this.listeners) if (other.tab !== tab) other.listener(key, value);
    };
    return {
      getItem: (key: string) => this.values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        this.log.push(`set ${key}`);
        this.values.set(key, value);
        tell(key, value);
      },
      removeItem: (key: string) => {
        if (!this.values.has(key)) return;
        this.log.push(`remove ${key}`);
        this.values.delete(key);
        tell(key, null);
      },
    };
  }
}

export class FakeMainAuth implements MainAuth {
  calls: string[] = [];
  signOutError: unknown = null;
  signOutThrows = false;
  setSessionError: unknown = null;
  refreshResult: { session: AuthSession | null; error: unknown } | null = null;
  getSessionResult: { session: AuthSession | null; error: unknown } | null = null;
  private storage: ReturnType<SharedStorage['forTab']>;
  private listeners: ((event: string) => void)[] = [];

  constructor(storage: ReturnType<SharedStorage['forTab']>) {
    this.storage = storage;
  }

  private stored(): AuthSession | null {
    const raw = this.storage.getItem('casa.auth');
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  }

  private emit(event: string) {
    for (const listener of this.listeners) listener(event);
  }

  async getSession() {
    this.calls.push('getSession');
    if (this.getSessionResult) {
      const { session: s, error } = this.getSessionResult;
      return { data: { session: s }, error };
    }
    return { data: { session: this.stored() }, error: null };
  }

  async refreshSession() {
    this.calls.push('refreshSession');
    const result = this.refreshResult ?? { session: session('access-2'), error: null };
    if (result.session) this.storage.setItem('casa.auth', JSON.stringify(result.session));
    return { data: { session: result.session }, error: result.error };
  }

  async setSession(tokens: { access_token: string; refresh_token: string }) {
    this.calls.push('setSession');
    if (this.setSessionError) return { error: this.setSessionError };
    this.storage.setItem('casa.auth', JSON.stringify(session(tokens.access_token)));
    this.emit('SIGNED_IN');
    return { error: null };
  }

  async signOut(options: { scope: 'local' }) {
    this.calls.push(`signOut ${options.scope}`);
    if (this.signOutThrows) throw new Error('offline');
    if (this.signOutError) return { error: this.signOutError };
    this.storage.removeItem('casa.auth');
    this.emit('SIGNED_OUT');
    return { error: null };
  }

  onAuthStateChange(callback: (event: string) => void) {
    this.calls.push('subscribe');
    this.listeners.push(callback);
    return {
      data: {
        subscription: {
          unsubscribe: () => {
            this.listeners = this.listeners.filter((l) => l !== callback);
          },
        },
      },
    };
  }
}

export function openTab(shared = new SharedStorage(), clock = new Clock()) {
  const tab = {};
  // Set right after creation; storage events cannot arrive before that.
  let controller: SessionController | null = null;
  const storage = shared.forTab(tab, (key, value) => controller?.onStorage(key, value));
  const auth = new FakeMainAuth(storage);
  controller = createSessionController({ auth, storage, now: clock.now });
  return { controller, auth, storage, shared, clock };
}

/** A tab that is already signed in and started. */
export async function signedInTab(shared = new SharedStorage(), clock = new Clock()) {
  const tab = openTab(shared, clock);
  tab.controller.start();
  await tab.controller.handOver(session());
  return tab;
}

export interface Call {
  path: string;
  authorization: string | null;
}

type Reply = Response | Error;

/** Stands in for our Worker. Replies are used in order; the last one repeats. */
export function fakeFetch(...replies: Reply[]) {
  const calls: Call[] = [];
  const fetch = async (input: string, init?: RequestInit) => {
    calls.push({ path: input, authorization: new Headers(init?.headers).get('Authorization') });
    const reply = replies.length > 1 ? replies.shift()! : replies[0]!;
    if (reply instanceof Error) throw reply;
    return reply.clone();
  };
  return { fetch, calls };
}

export const ok = (body: unknown) => Response.json(body);

export const me = (role = 'customer') => ok({ name: 'Ana', role });

export function fail(status: number, code: string, reference = '7KQ2M9XA') {
  return Response.json(
    { error: { code, message: 'x', reference } },
    { status, headers: { 'X-Reference-Code': reference } },
  );
}

type TempMethod = keyof TemporaryAuth;
interface TempReply {
  session?: AuthSession | null;
  error?: unknown;
}

/** A tab plus stand-ins for the temporary client and the Worker, writing to one log. */
export async function flowSetup(...replies: Reply[]) {
  const tab = openTab();
  tab.controller.start();
  const log = tab.auth.calls;
  log.length = 0;
  const server = fakeFetch(...(replies.length ? replies : [me()]));
  const fetch = (input: string, init?: RequestInit) => {
    log.push(`GET ${input}`);
    return server.fetch(input, init);
  };

  /** Replies by method, used in order; the last one repeats. */
  const script: Partial<Record<TempMethod, TempReply[]>> = {};
  const args: { method: TempMethod; args: unknown[] }[] = [];
  const next = (method: TempMethod, values: unknown[]) => {
    log.push(`temp.${method}`);
    args.push({ method, args: values });
    const queue = script[method];
    const reply = (queue && queue.length > 1 ? queue.shift() : queue?.[0]) ?? {};
    return { session: reply.session ?? null, error: reply.error ?? null };
  };
  const answer = async (method: TempMethod, values: unknown[]) => ({
    error: next(method, values).error,
  });
  const withSession = async (method: TempMethod, values: unknown[]) => {
    const { session: s, error } = next(method, values);
    return { data: { session: s }, error };
  };
  let clients = 0;
  const temporary = (): TemporaryAuth => {
    clients += 1;
    let held: AuthSession | null = null;
    const keep = async (method: TempMethod, values: unknown[]) => {
      const result = await withSession(method, values);
      held = result.data.session ?? held;
      return result;
    };
    return {
      signUp: (...a) => answer('signUp', a),
      resend: (...a) => answer('resend', a),
      resetPasswordForEmail: (...a) => answer('resetPasswordForEmail', a),
      signInWithPassword: (...a) => keep('signInWithPassword', a),
      verifyOtp: (...a) => keep('verifyOtp', a),
      getSession: async () => ({ data: { session: held }, error: null }),
      updateUser: (...a) => answer('updateUser', a),
      signOut: (...a) => answer('signOut', a),
    };
  };
  const argsOf = (method: TempMethod) => args.filter((a) => a.method === method).map((a) => a.args);
  return {
    ...tab,
    log,
    script,
    argsOf,
    server,
    clientCount: () => clients,
    deps: { temporary, fetch, session: tab.controller },
  };
}

/** True when nothing of a session ever reached the main client or its storage. */
export function neverReachedMain(tab: { log: string[]; shared: SharedStorage }) {
  return !tab.log.includes('setSession') && !tab.shared.values.has('casa.auth');
}
