import { describe, expect, test } from 'vitest';
import { type Refusal, refusedSwitch } from '../../../src/pages/services/switching.ts';

const service = { kind: 'service', name: 'GAIA' } as const;
const addon = { kind: 'addon', name: 'Ventosa' } as const;
const r = { reference: 'X' };

describe('C-20 C-25 C-36 C-28 a refused switch', () => {
  test('after a lost answer, a stale refusal does not say it was not changed', () => {
    const stale = { kind: 'stale', ...r } as const;
    const target = { ...addon, on: false };
    expect(refusedSwitch(target, stale, 'switching', true).title).toBe('Ventosa');
    expect(refusedSwitch(target, stale).title).toBe('Ventosa was not changed');
  });

  test.each([
    [
      'a service with no length',
      { ...service, on: true },
      { kind: 'length_missing', ...r },
      'GAIA cannot be switched on',
      'Set the length before switching this on.',
      'Set the length',
      'length',
    ],
    [
      'an add-on with no minutes',
      { ...addon, on: true },
      { kind: 'length_missing', ...r },
      'Ventosa cannot be switched on',
      'Set the extra minutes before switching this on.',
      'Set the minutes',
      'length',
    ],
    [
      'a package with an add-on that is off',
      { ...service, on: true },
      { kind: 'addon_unavailable', names: ['A', 'B'], ...r },
      'GAIA cannot be switched on',
      'Switch on A, B first, or remove it from this service.',
      'Edit service',
      'edit',
    ],
    [
      'an add-on in a package',
      { ...addon, on: false },
      { kind: 'addon_in_use', names: ['P'], ...r },
      'Ventosa cannot be switched off',
      'It is included in: P. Remove it from them, or switch them off, first.',
      'Go to services',
      'services',
    ],
    [
      'a stale item',
      { ...addon, on: false },
      { kind: 'stale', ...r },
      'Ventosa was not changed',
      'Someone else changed this item. Reload it and check before saving again.',
      'Reload',
      'reload',
    ],
    [
      'a lost answer',
      { ...addon, on: false },
      { kind: 'unavailable', ...r },
      'Ventosa',
      'We could not confirm that Ventosa was changed. Check your connection, then try again.',
      'Try again',
      'retry',
    ],
    [
      'an error the server answered',
      { ...addon, on: false },
      { kind: 'internal', ...r },
      'Ventosa was not changed',
      'We could not complete that request. Reference code: X',
      'Try again',
      'retry',
    ],
  ] as const)('%s', (_name, target, result, title, message, button, action) => {
    expect(refusedSwitch(target, result as unknown as Refusal)).toEqual({ title, message, button, action });
  });
});
