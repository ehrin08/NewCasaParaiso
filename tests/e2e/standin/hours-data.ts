// The stand-in for the opening hours requests (design 0005, sections 4, 7 and 9). It works
// out days only as far as the screens need, and refuses unknown keys and wrong shapes as the
// Worker does. Its "today" is whatever a test sets: the screens must take it from here.

import type { Route } from '@playwright/test';
import type {
  DatedChange,
  ErrorCode,
  LocalDate,
  NewDatedChange,
  OpeningDay,
  UsualHours,
} from '../../../shared/api.ts';
import {
  checkNewDatedChange,
  checkUsualHours,
  isLocalDate,
  isLocalMonth,
  isLocalTime,
} from '../../../shared/hours.ts';

type Rule = Omit<DatedChange, 'action'> & { requestKey?: string };

export type HoursFault =
  /** No connection. */
  | 'offline'
  /** The save happens, and then the answer is lost. */
  | 'lost'
  | { status: number; code: ErrorCode; fields?: object };

const plus = (date: LocalDate, days: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
};

export const rule = (id: number, extra: Partial<Rule> & Pick<Rule, 'startsOn'>): Rule => ({
  id,
  type: 'closed',
  endsOn: extra.startsOn,
  startTime: null,
  endTime: null,
  reason: `Reason ${id}`,
  ...extra,
});

export class HoursStandIn {
  today = '2026-12-26';
  usual: UsualHours = { version: 1, opensAt: '13:00', closesAt: '23:00', cleaningGapMinutes: 15 };
  rules: Rule[] = [];
  /** The days answer's "today", when it is not the hours answer's. */
  daysToday: string | null = null;
  /** Every request that writes, oldest first. */
  saves: { method: string; path: string; body: Record<string, unknown> }[] = [];
  /** Every read, as path and query. */
  reads: string[] = [];
  readFault: HoursFault | null = null;
  daysFault: HoursFault | null = null;
  partFault: HoursFault | null = null;
  saveFault: HoursFault | null = null;
  private nextId = 100;
  /** Who added a key, and who ended or removed a change. */
  private keys = new Map<string, { by: string; sent: string; id: number }>();
  private done = new Map<string, string>();
  private usualBy = '';
  private gates: Partial<Record<string, Promise<void>>> = {};

  /**
   * Holds answers until the returned function is called: of one kind, or the days of one
   * month ("2027-01"). A held read of the hours answers with what it found when asked.
   */
  hold(kind: string = 'save'): () => void {
    let release!: () => void;
    this.gates[kind] = new Promise((resolve) => (release = resolve));
    return () => {
      delete this.gates[kind];
      release();
    };
  }

  get lastDate() {
    return `${Number(this.today.slice(0, 4)) + 2}${this.today.slice(4)}`;
  }

  /** Someone else, on another device. */
  elsewhere(act: 'usual' | 'end' | 'remove', id?: number) {
    if (act === 'usual') {
      this.usual = { ...this.usual, version: this.usual.version + 1, opensAt: '14:00' };
      this.usualBy = 'someone else';
      return;
    }
    this.apply(act, id!);
    this.done.set(`${act}-${id}`, 'someone else');
  }

  private apply(act: 'end' | 'remove', id: number) {
    if (act === 'end') {
      const found = this.rules.find((one) => one.id === id)!;
      found.endsOn = plus(this.today, -1);
    } else this.rules = this.rules.filter((one) => one.id !== id);
  }

  private action(one: Rule): DatedChange['action'] {
    if (one.endsOn !== null && one.endsOn < this.today) return null;
    return one.startsOn < this.today ? 'end' : 'remove';
  }

  private hours() {
    const all = this.rules.map(({ requestKey, ...one }) => ({
      ...one,
      action: this.action(one),
      ...(requestKey && {}),
    }));
    const current = all.filter((one) => one.action !== null);
    const past = all.filter((one) => one.action === null);
    current.sort((a, b) => a.startsOn.localeCompare(b.startsOn) || a.id - b.id);
    past.sort(
      (a, b) =>
        b.endsOn!.localeCompare(a.endsOn!) || a.startsOn.localeCompare(b.startsOn) || a.id - b.id,
    );
    return {
      today: this.today,
      lastDate: this.lastDate,
      usual: this.usual,
      changes: [...current, ...past],
    };
  }

  private on(date: LocalDate) {
    return this.rules
      .filter((one) => one.startsOn <= date && (one.endsOn === null || one.endsOn >= date))
      .sort((a, b) => a.id - b.id);
  }

  private day(date: LocalDate): OpeningDay {
    const rules = this.on(date);
    const closed = rules.find((one) => one.type === 'closed');
    if (closed) return { date, state: 'closed', open: [], reasons: [closed.reason] };
    const special = rules.find((one) => one.type === 'special_hours');
    let open = [
      {
        from: special?.startTime ?? this.usual.opensAt,
        to: special?.endTime ?? this.usual.closesAt,
      },
    ];
    const base = open[0]!;
    const cuts = rules.filter(
      (one) =>
        one.type === 'partial_closure' && one.startTime! < base.to && one.endTime! > base.from,
    );
    for (const cut of cuts) {
      open = open
        .flatMap((range) => [
          { from: range.from, to: cut.startTime! < range.to ? cut.startTime! : range.to },
          { from: cut.endTime! > range.from ? cut.endTime! : range.from, to: range.to },
        ])
        .filter((range) => range.from < range.to);
    }
    const reasons = cuts.map((one) => one.reason);
    if (!open.length) return { date, state: 'closed', open, reasons };
    return {
      date,
      state: cuts.length ? 'part_closed' : special ? 'special' : 'open',
      open,
      reasons: [...(special ? [special.reason] : []), ...reasons],
    };
  }

  private refuse(route: Route, status: number, code: ErrorCode, extra: object = {}) {
    return route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'X-Reference-Code': '7KQ2M9XA' },
      body: JSON.stringify({ error: { code, message: 'x', reference: '7KQ2M9XA', ...extra } }),
    });
  }

  private fault(route: Route, fault: Exclude<HoursFault, 'lost'>) {
    if (fault === 'offline') return route.abort('internetdisconnected');
    const { status, code, ...extra } = fault;
    return this.refuse(route, status, code, extra);
  }

  private async read(route: Route, url: URL) {
    this.reads.push(url.pathname + url.search);
    const query = Object.fromEntries(url.searchParams);
    const only = (...keys: string[]) => Object.keys(query).every((key) => keys.includes(key));
    const fail = (fault: HoursFault | null) =>
      fault && fault !== 'lost' ? this.fault(route, fault) : null;
    const bad = () => this.refuse(route, 400, 'bad_request');

    if (url.pathname === '/api/admin/hours') {
      const found = structuredClone(this.hours());
      await this.gates.read;
      return fail(this.readFault) ?? route.fulfill({ json: found });
    }
    if (url.pathname === '/api/admin/hours/days') {
      await (this.gates[query.month!] ?? this.gates.days);
      if (!only('month') || !isLocalMonth(query.month)) return bad();
      const month = query.month;
      const failed = fail(this.daysFault);
      if (failed) return failed;
      const days: OpeningDay[] = [];
      for (let date = `${month}-01`; date.startsWith(month); date = plus(date, 1)) {
        if (date >= this.today) days.push(this.day(date));
      }
      return route.fulfill({ json: { today: this.daysToday ?? this.today, days } });
    }
    if (url.pathname === '/api/admin/hours/part-closure') {
      await this.gates.part;
      const { from, to, start, end } = query;
      if (
        !only('from', 'to', 'start', 'end') ||
        !isLocalDate(from) ||
        (to !== undefined && !isLocalDate(to)) ||
        !isLocalTime(start, 'start') ||
        !isLocalTime(end, 'end') ||
        end <= start
      ) {
        return bad();
      }
      if (from < this.today || from > this.lastDate || (to ?? from) > this.lastDate) return bad();
      const failed = fail(this.partFault);
      if (failed) return failed;
      let closesOpenTime = false;
      const last = to ?? plus(this.lastDate, 1);
      for (let date = from; date <= last && !closesOpenTime; date = plus(date, 1)) {
        closesOpenTime = this.day(date).open.some((r) => start < r.to && end > r.from);
      }
      return route.fulfill({ json: { closesOpenTime } });
    }
    return this.refuse(route, 404, 'not_found');
  }

  /** For a person who has already been let in. */
  async handle(route: Route, url: URL, person: string) {
    const request = route.request();
    const method = request.method();
    if (method === 'GET') return this.read(route, url);

    const path = url.pathname;
    const body = request.postDataJSON() as Record<string, unknown>;
    this.saves.push({ method, path, body });
    await this.gates.save;
    if (this.saveFault && this.saveFault !== 'lost') return this.fault(route, this.saveFault);

    const only = (...keys: string[]) =>
      Object.keys(body).length === keys.length && keys.every((key) => key in body);
    const bad = () => this.refuse(route, 400, 'bad_request');
    const invalid = (fields: object) =>
      Object.keys(fields).length
        ? this.refuse(route, 422, 'invalid', { fields })
        : this.refuse(route, 400, 'bad_request');
    const answer = (status: number) =>
      this.saveFault === 'lost'
        ? route.abort('internetdisconnected')
        : route.fulfill({ status, json: this.hours() });

    if (method === 'PUT' && path === '/api/admin/hours/usual') {
      if (!only('version', 'opensAt', 'closesAt', 'cleaningGapMinutes')) return bad();
      const checked = checkUsualHours(body);
      if (!checked.ok) return invalid(checked.fields);
      const { version, ...wanted } = checked.value;
      const same = Object.entries(wanted).every(
        ([key, value]) => this.usual[key as keyof UsualHours] === value,
      );
      if (this.usual.version !== version) {
        const repeat = this.usual.version - 1 === version && same && this.usualBy === person;
        return repeat ? answer(200) : this.refuse(route, 409, 'stale');
      }
      this.usual = { version: version + 1, ...wanted };
      this.usualBy = person;
      return answer(200);
    }

    if (method === 'POST' && path === '/api/admin/hours/changes') {
      const keys = ['requestKey', 'type', 'startsOn', 'endsOn', 'startTime', 'endTime', 'reason'];
      if (!only(...keys)) return bad();
      const checked = checkNewDatedChange(body);
      if (!checked.ok) return invalid(checked.fields);
      const { requestKey, ...change }: NewDatedChange = checked.value;
      const sent = JSON.stringify(change);
      const before = this.keys.get(requestKey);
      if (before) {
        if (before.by !== person || before.sent !== sent) {
          return this.refuse(route, 409, 'already_added');
        }
        const still = this.rules.find((one) => one.id === before.id);
        return still && still.endsOn === change.endsOn
          ? answer(201)
          : this.refuse(route, 409, 'out_of_date');
      }
      if (change.startsOn < this.today) {
        return invalid({ startsOn: 'Choose today or a later date.' });
      }
      const tooFar = 'Choose a date within the next two years.';
      if (change.startsOn > this.lastDate) return invalid({ startsOn: tooFar });
      if (change.endsOn !== null && change.endsOn > this.lastDate) {
        return invalid({ endsOn: tooFar });
      }
      const overlaps =
        change.type === 'special_hours' &&
        this.rules.some(
          (one) =>
            one.type === 'special_hours' &&
            (change.endsOn === null || one.startsOn <= change.endsOn) &&
            (one.endsOn === null || one.endsOn >= change.startsOn),
        );
      if (overlaps) return this.refuse(route, 409, 'hours_overlap');
      const id = ++this.nextId;
      this.rules.push({ id, ...change });
      this.keys.set(requestKey, { by: person, sent, id });
      return answer(201);
    }

    const found = /^\/api\/admin\/hours\/changes\/(\d+)\/(end|remove)$/.exec(path);
    if (method === 'POST' && found) {
      if (!only()) return bad();
      const id = Number(found[1]);
      const act = found[2] as 'end' | 'remove';
      const one = this.rules.find((other) => other.id === id);
      if (one && this.action(one) === act) {
        this.apply(act, id);
        this.done.set(`${act}-${id}`, person);
        return answer(200);
      }
      const by = this.done.get(`${act}-${id}`);
      if (by === person) return answer(200);
      return this.refuse(route, 409, by ? 'stale' : 'out_of_date');
    }
    return this.refuse(route, 404, 'not_found');
  }
}
