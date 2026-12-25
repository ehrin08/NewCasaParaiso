// The API contract: docs/decisions/0003-foundation-and-sign-in-design.md, section 3, and
// 0004-catalogue-design.md, sections 6 and 7.

export type Role = 'super_admin' | 'admin' | 'receptionist' | 'therapist' | 'customer';

export type Home = 'admin' | 'reception' | 'therapist' | 'appointments';

/** GET /api/health */
export interface HealthResponse {
  status: 'ok';
}

/** GET /api/me */
export interface MeResponse {
  name: string;
  role: Role;
}

/** GET /api/home/:home */
export interface HomeResponse {
  home: Home;
  name: string;
  role: Role;
}

export type Category = 'massage' | 'nails';

export interface CatalogueService {
  id: number;
  version: number;
  slug: string;
  name: string;
  category: Category;
  description: string | null;
  /** Whole centavos: 64950 is ₱649.50. */
  priceCentavos: number;
  priceIsFrom: boolean;
  /** null: not known yet. Only while switched off. */
  durationMinutes: number | null;
  earnsCommission: boolean;
  includesVipRoom: boolean;
  isActive: boolean;
  includedAddonIds: number[];
}

export interface CatalogueAddon {
  id: number;
  version: number;
  code: string;
  name: string;
  category: Category;
  description: string | null;
  priceCentavos: number;
  /** Extra minutes. 0 adds no time; null is not known yet. */
  durationMinutes: number | null;
  isActive: boolean;
}

/** GET /api/admin/catalogue. Both lists by name, ignoring capitals. */
export interface Catalogue {
  services: CatalogueService[];
  addons: CatalogueAddon[];
}

export type ServiceFields = Pick<
  CatalogueService,
  | 'name'
  | 'description'
  | 'priceCentavos'
  | 'priceIsFrom'
  | 'durationMinutes'
  | 'includesVipRoom'
  | 'includedAddonIds'
>;
export type AddonFields = Pick<
  CatalogueAddon,
  'name' | 'description' | 'priceCentavos' | 'durationMinutes'
>;

/** POST. The new item starts switched off. */
export type NewService = ServiceFields & { category: Category };
export type NewAddon = AddonFields & { category: Category };

/** PUT. Every field, and the version that was loaded. */
export type ServiceChange = ServiceFields & { version: number };
export type AddonChange = AddonFields & { version: number };

/** PUT .../active */
export interface ActiveChange {
  version: number;
  isActive: boolean;
}

/** A field that a form can mark. */
export type CatalogueField = keyof NewService;

export type CommonErrorCode =
  | 'unauthenticated' // 401
  | 'forbidden' // 403
  | 'account_inactive' // 403
  | 'email_unverified' // 403
  | 'no_profile' // 403
  | 'not_found' // 404
  | 'rate_limited' // 429
  | 'internal' // 500
  | 'unavailable'; // 503

/** Only from requests that write. */
export type SaveErrorCode =
  | 'bad_request' // 400
  | 'invalid' // 422, with `fields`
  | 'name_taken' // 409
  | 'stale' // 409
  | 'length_missing' // 409
  | 'addon_in_use' // 409, with `names` of packages
  | 'addon_unavailable'; // 409, with `names` of add-ons

export type ErrorCode = CommonErrorCode | SaveErrorCode;

/** Every error answer. The X-Reference-Code header carries the same reference. */
export interface ApiError {
  error: {
    code: ErrorCode;
    message: string;
    reference: string;
    fields?: Partial<Record<CatalogueField, string>>;
    names?: string[];
  };
}
