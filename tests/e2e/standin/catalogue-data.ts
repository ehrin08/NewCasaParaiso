// A small made-up catalogue and the stand-in for the catalogue requests. It follows the
// rules of design 0004 only as far as the screens need them.

import type { Route } from '@playwright/test';
import type { CatalogueAddon, CatalogueService, ErrorCode } from '../../../shared/api.ts';

const addon = (
  id: number,
  name: string,
  extra: Partial<CatalogueAddon> = {},
): CatalogueAddon => ({
  id,
  version: 1,
  code: name.toLowerCase().replaceAll(' ', '-'),
  name,
  category: 'massage',
  description: null,
  priceCentavos: 20000,
  durationMinutes: 0,
  isActive: true,
  ...extra,
});

export const service = (
  id: number,
  name: string,
  extra: Partial<CatalogueService> = {},
): CatalogueService => ({
  id,
  version: 1,
  slug: name.toLowerCase().replaceAll(' ', '-'),
  name,
  category: 'massage',
  description: null,
  priceCentavos: 49900,
  priceIsFrom: false,
  durationMinutes: 60,
  earnsCommission: (extra.category ?? 'massage') === 'massage',
  includesVipRoom: false,
  isActive: true,
  includedAddonIds: [],
  ...extra,
});

export const sampleAddons = (): CatalogueAddon[] => [
  addon(1, 'Ventosa'),
  addon(2, 'Hot Compress'),
  addon(3, 'Hot Stone'),
  addon(4, 'VIP Room'),
  addon(5, 'Back Massage', { durationMinutes: 30, priceCentavos: 29900 }),
  addon(6, 'Removal', { category: 'nails', durationMinutes: null, isActive: false }),
];

export const sampleServices = (): CatalogueService[] => [
  service(11, 'AURORA BREEZE', {
    priceCentavos: 84900,
    durationMinutes: 120,
    includesVipRoom: true,
    includedAddonIds: [1, 2, 3],
    description: 'Extended Full Body Massage package with add-ons and VIP Room access.',
  }),
  service(12, 'GAIA TOUCH'),
  service(13, 'Gel Polish Plain', {
    category: 'nails',
    priceIsFrom: true,
    durationMinutes: null,
    isActive: false,
  }),
];

const SERVICE_KEYS = [
  'name',
  'description',
  'priceCentavos',
  'priceIsFrom',
  'durationMinutes',
  'includesVipRoom',
  'includedAddonIds',
];
const ADDON_KEYS = ['name', 'description', 'priceCentavos', 'durationMinutes'];

/** As the Worker: a request may hold these keys and no others (design 0004, section 6). */
function allowedKeys(kind: string, adding: boolean, switching: boolean) {
  if (switching) return ['version', 'isActive'];
  return [adding ? 'category' : 'version', ...(kind === 'services' ? SERVICE_KEYS : ADDON_KEYS)];
}

/** An answer to a catalogue request in place of the usual one. */
export type CatalogueFault =
  /** No connection. */
  | 'offline'
  /** The save happens, and then the answer is lost. */
  | 'lost'
  | { status: number; code: ErrorCode; fields?: object; names?: string[] };

export class CatalogueStandIn {
  services = sampleServices();
  addons = sampleAddons();
  /** Every request that writes, oldest first. */
  saves: { method: string; path: string; body: Record<string, unknown> }[] = [];
  reads = 0;
  readFault: CatalogueFault | null = null;
  saveFault: CatalogueFault | null = null;
  private gate: Promise<void> | null = null;
  private nextId = 100;

  /** Holds every save until the returned function is called. */
  hold(): () => void {
    let release!: () => void;
    this.gate = new Promise((resolve) => (release = resolve));
    return () => {
      this.gate = null;
      release();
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

  private fault(route: Route, fault: Exclude<CatalogueFault, 'lost'>) {
    if (fault === 'offline') return route.abort('internetdisconnected');
    const { status, code, ...extra } = fault;
    return this.refuse(route, status, code, extra);
  }

  /** For a person who has already been let in. */
  async handle(route: Route, path: string) {
    const request = route.request();
    const method = request.method();
    if (method === 'GET') {
      this.reads++;
      if (this.readFault && this.readFault !== 'lost') return this.fault(route, this.readFault);
      return route.fulfill({ json: { services: this.services, addons: this.addons } });
    }

    const body = request.postDataJSON() as Record<string, unknown>;
    this.saves.push({ method, path, body });
    await this.gate;
    if (this.saveFault && this.saveFault !== 'lost') return this.fault(route, this.saveFault);

    const [, , , kind, id, active] = path.split('/');
    const isService = kind === 'services';
    const allowed = allowedKeys(kind!, !id, !!active);
    if (!Object.keys(body).every((key) => allowed.includes(key))) {
      return this.refuse(route, 400, 'bad_request');
    }
    const list: (CatalogueService | CatalogueAddon)[] = isService ? this.services : this.addons;
    const old = id ? list.find((one) => one.id === Number(id)) : undefined;
    if (id && !old) return this.refuse(route, 404, 'not_found');
    if (old && old.version !== body.version) return this.refuse(route, 409, 'stale');

    let saved: CatalogueService | CatalogueAddon;
    if (active) {
      const on = body.isActive as boolean;
      if (on && old!.durationMinutes === null) return this.refuse(route, 409, 'length_missing');
      if (on && isService) {
        const off = (old as CatalogueService).includedAddonIds
          .map((one) => this.addons.find((a) => a.id === one)!)
          .filter((a) => !a.isActive);
        if (off.length) {
          return this.refuse(route, 409, 'addon_unavailable', { names: off.map((a) => a.name) });
        }
      }
      if (!on && !isService) {
        const using = this.services.filter((s) => s.isActive && s.includedAddonIds.includes(old!.id));
        if (using.length) {
          return this.refuse(route, 409, 'addon_in_use', { names: using.map((s) => s.name) });
        }
      }
      saved = { ...old!, isActive: on, version: old!.version + 1 };
    } else {
      const name = body.name as string;
      if (list.some((one) => one !== old && one.name.toLowerCase() === name.toLowerCase())) {
        return this.refuse(route, 409, 'name_taken');
      }
      const fields = { ...body };
      delete fields.version;
      if (old) {
        saved = { ...old, ...fields, version: old.version + 1 } as typeof old;
      } else {
        const made = ++this.nextId;
        const base = { id: made, version: 1, isActive: false, ...fields };
        const slug = name.toLowerCase().replaceAll(' ', '-');
        saved = (
          isService
            ? { ...base, slug, earnsCommission: fields.category === 'massage' }
            : { ...base, code: slug }
        ) as CatalogueService;
      }
    }
    if (old) list[list.indexOf(old)] = saved;
    else list.push(saved);
    if (this.saveFault === 'lost') return route.abort('internetdisconnected');
    return route.fulfill({ status: old ? 200 : 201, json: saved });
  }
}
