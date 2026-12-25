import { describe, expect, it } from 'vitest';
import { HOME_PAGES, isStaff, ROLE_LABELS } from '../../../src/app/roles.ts';

describe('role labels', () => {
  it('names every role as the screen spec does', () => {
    expect(ROLE_LABELS).toEqual({
      super_admin: 'Owner',
      admin: 'Administrator',
      receptionist: 'Receptionist',
      therapist: 'Spa specialist',
      customer: 'Customer',
    });
  });

  it('gives everyone except customers the staff look', () => {
    expect(isStaff('customer')).toBe(false);
    for (const role of ['super_admin', 'admin', 'receptionist', 'therapist'] as const) {
      expect(isStaff(role)).toBe(true);
    }
  });
});

describe('home pages', () => {
  it('has the titles and menu links of sections 3.2 and 5.7', () => {
    expect(HOME_PAGES).toEqual({
      admin: { title: 'Admin Today', navLabel: 'Today', staff: true },
      reception: { title: 'Reception Today', navLabel: 'Today', staff: true },
      therapist: { title: 'Your day', navLabel: 'Today', staff: true },
      appointments: { title: 'My appointments', navLabel: 'My appointments', staff: false },
    });
  });
});
