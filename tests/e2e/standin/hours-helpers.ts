import type { Page } from '@playwright/test';
import type { Role } from '../../../shared/api.ts';
import { expect, heading, person, signIn } from './stand-ins.ts';

export const TITLE = 'Casa Paraiso Body and Wellness Spa';
export const UNCONFIRMED =
  'We could not confirm that this was saved. Check your connection, then try again.';
export const STALE = 'Someone else changed this. Reload and check before saving again.';
export const OUT_OF_DATE = 'This change is no longer as shown. Reload and check.';
export const NEW_YEAR = 'Friday, January 1, 2027';

export const asAdmin = (page: Page, role: Role = 'admin') => signIn(page, person(role));

export async function openHours(page: Page, search = '') {
  await page.goto(`/admin/hours${search}`);
  await expect(heading(page, 'Opening hours')).toBeVisible();
  await expect(page.getByRole('table', { name: /^Opening hours, / })).toBeVisible();
}

export async function openAdd(page: Page) {
  await page.goto('/admin/hours/new');
  await expect(box(page, 'Reason')).toBeVisible();
}

export async function openUsual(page: Page) {
  await page.goto('/admin/hours/usual');
  await expect(box(page, 'Opening time')).toBeVisible();
}

export const box = (page: Page, label: string) => page.getByLabel(label, { exact: true });
export const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
export const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
export const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
export const dialog = (page: Page) => page.getByRole('dialog');
export const toast = (page: Page, message: string) =>
  page.getByRole('status').filter({ hasText: message });
export const summary = (page: Page) =>
  page.getByRole('region', { name: 'What will happen' }).getByRole('status');
export const rows = (page: Page) => page.locator('.changes tbody tr, .changes ul.cards > li');
export const count = (page: Page) => page.getByRole('status').filter({ hasText: /^Showing/ });
export const month = (page: Page, name: string) =>
  page.getByRole('heading', { level: 2, name, exact: true });
/** The calendar cell of a date written "2027-01-01". */
export const cell = (page: Page, date: string) => page.locator(`td[data-date="${date}"]`);

export async function sideways(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}
