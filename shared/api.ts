// The API contract: docs/decisions/0003-foundation-and-sign-in-design.md, section 3, and
// 0004-catalogue-design.md, sections 6 and 7, and 0005-opening-hours-design.md, section 8.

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

/** "2027-01-01": a Manila calendar date. Never put through a time zone. */
export type LocalDate = string;
/** "13:00". An end may be "24:00", midnight at the end of the date, and is never "00:00". */
export type LocalTime = string;

export interface UsualHours {
  version: number;
  opensAt: LocalTime;
  closesAt: LocalTime;
  cleaningGapMinutes: number;
}
export type UsualHoursChange = UsualHours;

export type DatedChangeType = 'closed' | 'special_hours' | 'partial_closure';

export interface DatedChange {
  id: number;
  type: DatedChangeType;
  startsOn: LocalDate;
  /** null: until further notice. */
  endsOn: LocalDate | null;
  /** Both null for `closed`. */
  startTime: LocalTime | null;
  endTime: LocalTime | null;
  reason: string;
  /** What may be done now. null: it is over. */
  action: 'end' | 'remove' | null;
}

export type NewDatedChange = Omit<DatedChange, 'id' | 'action'> & {
  /** One per form visit, so that a repeat never adds a second change. */
  requestKey: string;
};

/** GET /api/admin/hours, and the answer to every save. */
export interface OpeningHours {
  today: LocalDate;
  /** The latest first or last date that may be chosen. */
  lastDate: LocalDate;
  usual: UsualHours;
  /** Current and coming by first date, then past ones, most recent first. */
  changes: DatedChange[];
}

export interface OpeningDay {
  date: LocalDate;
  state: 'open' | 'special' | 'part_closed' | 'closed';
  /** Empty when closed. */
  open: { from: LocalTime; to: LocalTime }[];
  reasons: string[];
}

/** GET /api/admin/hours/days. Days before today are left out. */
export interface OpeningDays {
  today: LocalDate;
  days: OpeningDay[];
}

export interface PartClosureCheck {
  closesOpenTime: boolean;
}

export type HoursField =
  | 'opensAt' | 'closesAt' | 'cleaningGapMinutes'
  | 'type' | 'startsOn' | 'endsOn' | 'startTime' | 'endTime' | 'reason';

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
  | 'addon_unavailable' // 409, with `names` of add-ons
  | 'out_of_date' // 409, no longer as shown, but nobody else did it
  | 'hours_overlap' // 409
  | 'already_added'; // 409, the same form was already saved with other values

export type ErrorCode = CommonErrorCode | SaveErrorCode;

/** Every error answer. The X-Reference-Code header carries the same reference. */
export interface ApiError {
  error: {
    code: ErrorCode;
    message: string;
    reference: string;
    fields?: Partial<Record<CatalogueField | HoursField, string>>;
    names?: string[];
  };
}
