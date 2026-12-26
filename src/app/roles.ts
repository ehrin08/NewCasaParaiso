// Screen words for roles and home pages. Change a role's label here and nowhere else.

import type { Home, Role } from '../../shared/api.ts';
import { HOMES } from '../../shared/roles.ts';

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Owner',
  admin: 'Administrator',
  receptionist: 'Receptionist',
  // Neutral, because nail staff and massage therapists share the role (screen spec 3.3).
  therapist: 'Spa specialist',
  customer: 'Customer',
};

/** Everyone except customers sees the plainer staff look. */
export const isStaff = (role: Role) => role !== 'customer';

export const HOME_PAGES: Record<Home, { title: string; navLabel: string; staff: boolean }> = {
  admin: { title: 'Admin Today', navLabel: 'Today', staff: true },
  reception: { title: 'Reception Today', navLabel: 'Today', staff: true },
  therapist: { title: 'Your day', navLabel: 'Today', staff: true },
  appointments: { title: 'My appointments', navLabel: 'My appointments', staff: false },
};

/**
 * The menu (screen specs: catalogue section 1, opening hours section 1). Only the owner and
 * administrators get "Services" and "Opening hours", and only once the server has said who this is.
 */
export function menuLinks(home: Home, role?: Role): { to: string; label: string }[] {
  const own = { to: HOMES[home].path, label: HOME_PAGES[home].navLabel };
  return role === 'super_admin' || role === 'admin'
    ? [
        own,
        { to: '/admin/services', label: 'Services' },
        { to: '/admin/hours', label: 'Opening hours' },
      ]
    : [own];
}
