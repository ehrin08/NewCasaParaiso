// The API contract: docs/decisions/0003-foundation-and-sign-in-design.md, section 3.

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

export type ErrorCode =
  | 'unauthenticated' // 401
  | 'forbidden' // 403
  | 'account_inactive' // 403
  | 'email_unverified' // 403
  | 'no_profile' // 403
  | 'not_found' // 404
  | 'rate_limited' // 429
  | 'internal' // 500
  | 'unavailable'; // 503

/** Every error answer. The X-Reference-Code header carries the same reference. */
export interface ApiError {
  error: {
    code: ErrorCode;
    message: string;
    reference: string;
  };
}
