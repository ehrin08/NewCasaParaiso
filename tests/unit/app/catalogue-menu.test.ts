import { describe, expect, test } from 'vitest';
import { menuLinks } from '../../../src/app/roles.ts';

describe('C-14, AC-10 the menu', () => {
  test.each(['super_admin', 'admin'] as const)('%s has three links in order', (role) => {
    expect(menuLinks('admin', role)).toEqual([
      { to: '/admin', label: 'Today' },
      { to: '/admin/services', label: 'Services' },
      { to: '/admin/hours', label: 'Opening hours' },
    ]);
  });

  test.each([
    ['receptionist', 'reception', '/reception', 'Today'],
    ['therapist', 'therapist', '/therapist', 'Today'],
    ['customer', 'appointments', '/my-appointments', 'My appointments'],
  ] as const)('%s has one link', (role, home, to, label) => {
    expect(menuLinks(home, role)).toEqual([{ to, label }]);
  });

  test('before the server has said who this is, only "Today"', () => {
    expect(menuLinks('admin')).toEqual([{ to: '/admin', label: 'Today' }]);
  });
});
