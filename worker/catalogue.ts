// The catalogue requests: design 0004, section 6. The database checks the account, the role
// and every rule that needs other rows. Names, prices and bodies are never logged.
import type { Context, Hono } from 'hono';
import type {
  AddonFields,
  Catalogue,
  CatalogueAddon,
  CatalogueService,
  ServiceFields,
} from '../shared/api.ts';
import {
  checkAddonChange,
  checkNewAddon,
  checkNewService,
  checkServiceChange,
  type Checked,
} from '../shared/catalogue.ts';
import { errorResponse, ROUTES } from './errors.ts';
import { bearerToken, limitBody, readObject, requireJson, requireToken } from './request.ts';
import { callApiFunction, type ApiFunction, type Bindings } from './supabase.ts';

type App = Hono<{ Bindings: Bindings }>;
type AppContext = Context<{ Bindings: Bindings }>;
type Body = Record<string, unknown>;
type Parameters = Record<string, unknown>;

// Every key each request may hold. Anything else is refused.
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
const NEW_SERVICE = new Set(['category', ...SERVICE_KEYS]);
const SERVICE_CHANGE = new Set(['version', ...SERVICE_KEYS]);
const NEW_ADDON = new Set(['category', ...ADDON_KEYS]);
const ADDON_CHANGE = new Set(['version', ...ADDON_KEYS]);
const ACTIVE_CHANGE = new Set(['version', 'isActive']);

const isObject = (value: unknown): value is Body =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;
const isVersion = (value: unknown): value is number =>
  isCount(value) && value >= 1 && value <= 2147483647;

/** The fields every item has, or null if the database did not answer as promised. */
function readItem(data: unknown) {
  if (!isObject(data)) return null;
  const { id, version, name, category, description, priceCentavos, durationMinutes, isActive } =
    data;
  if (!isCount(id) || !isCount(version) || typeof name !== 'string') return null;
  if (category !== 'massage' && category !== 'nails') return null;
  if (description !== null && typeof description !== 'string') return null;
  if (!isCount(priceCentavos) || typeof isActive !== 'boolean') return null;
  if (durationMinutes !== null && !isCount(durationMinutes)) return null;
  return {
    id,
    version,
    name,
    category: category as CatalogueService['category'],
    description,
    priceCentavos,
    durationMinutes,
    isActive,
  };
}

function readService(data: unknown): CatalogueService | null {
  const item = readItem(data);
  if (!item) return null;
  const { slug, priceIsFrom, earnsCommission, includesVipRoom, includedAddonIds } = data as Body;
  if (typeof slug !== 'string' || typeof priceIsFrom !== 'boolean') return null;
  if (typeof earnsCommission !== 'boolean' || typeof includesVipRoom !== 'boolean') return null;
  if (!Array.isArray(includedAddonIds) || !includedAddonIds.every(isCount)) return null;
  return { ...item, slug, priceIsFrom, earnsCommission, includesVipRoom, includedAddonIds };
}

function readAddon(data: unknown): CatalogueAddon | null {
  const item = readItem(data);
  if (!item) return null;
  const { code } = data as Body;
  return typeof code === 'string' ? { ...item, code } : null;
}

function readList<T>(data: unknown, read: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(data)) return null;
  const items = data.map(read);
  return items.includes(null) ? null : (items as T[]);
}

function readCatalogue(data: unknown): Catalogue | null {
  if (!isObject(data)) return null;
  const services = readList(data.services, readService);
  const addons = readList(data.addons, readAddon);
  return services && addons ? { services, addons } : null;
}

/** The id in the address: a plain positive whole number that JavaScript holds exactly. */
function readId(c: AppContext): number | null {
  const text = c.req.param('id') ?? '';
  const id = Number(text);
  return /^[1-9]\d*$/.test(text) && Number.isSafeInteger(id) ? id : null;
}

/** Calls the function that saves, and answers with the saved item. */
async function save(
  c: AppContext,
  name: ApiFunction,
  parameters: Parameters,
  read: (data: unknown) => object | null,
  status: 200 | 201,
) {
  const result = await callApiFunction(c.env, name, parameters, bearerToken(c));
  if (!result.ok) {
    // Adding names no item, so "not found" is not an answer it has.
    const code = status === 201 && result.code === 'not_found' ? 'internal' : result.code;
    return errorResponse(c, code, result.names && { names: result.names });
  }
  const item = read(result.data);
  return item ? c.json(item, status) : errorResponse(c, 'internal');
}

/** POST: the body, checked, then saved as a new item. */
async function add<T>(
  c: AppContext,
  keys: ReadonlySet<string>,
  check: (body: Body) => Checked<T>,
  name: ApiFunction,
  parameters: (value: T) => Parameters,
  read: (data: unknown) => object | null,
) {
  const body = await readObject(c, keys);
  if (!body) return errorResponse(c, 'bad_request');
  const checked = check(body);
  if (!checked.ok) return errorResponse(c, 'invalid', { fields: checked.fields });
  return save(c, name, { p_id: null, p_version: null, ...parameters(checked.value) }, read, 201);
}

/** PUT: as add, for the item in the address and the version that was loaded. */
async function change<T>(
  c: AppContext,
  keys: ReadonlySet<string>,
  check: (body: Body) => Checked<T>,
  name: ApiFunction,
  parameters: (value: T) => Parameters,
  read: (data: unknown) => object | null,
) {
  const id = readId(c);
  if (id === null) return errorResponse(c, 'not_found');
  const body = await readObject(c, keys);
  // A version cannot be marked on a form, so a wrong one is a broken request.
  if (!body || !isVersion(body.version)) return errorResponse(c, 'bad_request');
  const checked = check(body);
  if (!checked.ok) return errorResponse(c, 'invalid', { fields: checked.fields });
  const sent = { p_id: id, p_version: body.version, ...parameters(checked.value) };
  return save(c, name, sent, read, 200);
}

/** PUT .../active */
async function setActive(
  c: AppContext,
  name: ApiFunction,
  read: (data: unknown) => object | null,
) {
  const id = readId(c);
  if (id === null) return errorResponse(c, 'not_found');
  const body = await readObject(c, ACTIVE_CHANGE);
  if (!body || !isVersion(body.version) || typeof body.isActive !== 'boolean') {
    return errorResponse(c, 'bad_request');
  }
  const sent = { p_id: id, p_version: body.version, p_is_active: body.isActive };
  return save(c, name, sent, read, 200);
}

// The database parameters are written out one by one: a body is never passed on. The
// database ignores p_category when an item is changed, so null is sent.
const serviceParameters = (value: ServiceFields, category: string | null): Parameters => ({
  p_category: category,
  p_name: value.name,
  p_description: value.description,
  p_price_centavos: value.priceCentavos,
  p_price_is_from: value.priceIsFrom,
  p_duration_minutes: value.durationMinutes,
  p_includes_vip_room: value.includesVipRoom,
  p_included_addon_ids: value.includedAddonIds,
});

const addonParameters = (value: AddonFields, category: string | null): Parameters => ({
  p_category: category,
  p_name: value.name,
  p_description: value.description,
  p_price_centavos: value.priceCentavos,
  p_duration_minutes: value.durationMinutes,
});

export function catalogueRoutes(app: App) {
  app.get(ROUTES.catalogue, requireToken, async (c) => {
    const result = await callApiFunction(c.env, 'get_admin_catalogue', {}, bearerToken(c));
    if (!result.ok) return errorResponse(c, result.code === 'not_found' ? 'internal' : result.code);
    const catalogue = readCatalogue(result.data);
    return catalogue ? c.json<Catalogue>(catalogue) : errorResponse(c, 'internal');
  });

  app.post(ROUTES.services, requireToken, requireJson, limitBody, (c) =>
    add(
      c,
      NEW_SERVICE,
      checkNewService,
      'save_service',
      (value) => serviceParameters(value, value.category),
      readService,
    ),
  );
  app.put(ROUTES.service, requireToken, requireJson, limitBody, (c) =>
    change(
      c,
      SERVICE_CHANGE,
      checkServiceChange,
      'save_service',
      (value) => serviceParameters(value, null),
      readService,
    ),
  );
  app.put(ROUTES.serviceActive, requireToken, requireJson, limitBody, (c) =>
    setActive(c, 'set_service_active', readService),
  );

  app.post(ROUTES.addons, requireToken, requireJson, limitBody, (c) =>
    add(
      c,
      NEW_ADDON,
      checkNewAddon,
      'save_addon',
      (value) => addonParameters(value, value.category),
      readAddon,
    ),
  );
  app.put(ROUTES.addon, requireToken, requireJson, limitBody, (c) =>
    change(
      c,
      ADDON_CHANGE,
      checkAddonChange,
      'save_addon',
      (value) => addonParameters(value, null),
      readAddon,
    ),
  );
  app.put(ROUTES.addonActive, requireToken, requireJson, limitBody, (c) =>
    setActive(c, 'set_addon_active', readAddon),
  );
}
