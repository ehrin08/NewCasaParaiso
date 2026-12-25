import { describe, expect, it } from 'vitest';
import { formatManilaDate, pageTitle } from '../../../src/app/text.ts';

describe('formatManilaDate', () => {
  it('writes the date in full', () => {
    expect(formatManilaDate(new Date('2026-12-22T04:00:00Z'))).toBe('Tuesday, December 22, 2026');
  });

  it('uses Philippine time, not UTC, around midnight', () => {
    expect(formatManilaDate(new Date('2026-12-22T15:59:59Z'))).toBe('Tuesday, December 22, 2026');
    expect(formatManilaDate(new Date('2026-12-22T16:00:00Z'))).toBe('Wednesday, December 23, 2026');
  });
});

describe('pageTitle', () => {
  it('adds the business name after the page', () => {
    expect(pageTitle('Sign in')).toBe('Sign in | Casa Paraiso Body and Wellness Spa');
  });
});
