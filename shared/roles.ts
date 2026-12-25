import type { Home, Role } from './api.ts';

/** Each home page: its address and the roles that may open it. */
export const HOMES: Record<Home, { path: string; roles: readonly Role[] }> = {
  admin: { path: '/admin', roles: ['super_admin', 'admin'] },
  reception: { path: '/reception', roles: ['receptionist'] },
  therapist: { path: '/therapist', roles: ['therapist'] },
  appointments: { path: '/my-appointments', roles: ['customer'] },
};

/** Where each role lands. */
export const ROLE_HOME: Record<Role, Home> = {
  super_admin: 'admin',
  admin: 'admin',
  receptionist: 'reception',
  therapist: 'therapist',
  customer: 'appointments',
};
