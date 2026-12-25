import { expect, test } from 'vitest';
import type { Role } from '../../shared/api.ts';
import { HOMES, ROLE_HOME } from '../../shared/roles.ts';

test('each role lands on a home that allows it, and on no other', () => {
  for (const [role, home] of Object.entries(ROLE_HOME) as [Role, keyof typeof HOMES][]) {
    const allowed = Object.entries(HOMES)
      .filter(([, { roles }]) => roles.includes(role))
      .map(([name]) => name);
    expect(allowed).toEqual([home]);
  }
});
