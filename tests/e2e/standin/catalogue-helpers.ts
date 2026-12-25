import type { Page } from '@playwright/test';
import type { Role } from '../../../shared/api.ts';
import { expect, heading, person, signIn } from './stand-ins.ts';

export const DESKTOP = { width: 1280, height: 900 };
export const PHONE = { width: 360, height: 800 };

export const UNCONFIRMED =
  'We could not confirm that this was saved. Check your connection, then try again.';
export const STALE = 'Someone else changed this item. Reload it and check before saving again.';

export async function asAdmin(page: Page, role: Role = 'admin') {
  await signIn(page, person(role));
}

export async function openServices(page: Page, search = '') {
  await page.goto(`/admin/services${search}`);
  await expect(heading(page, 'Services')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /^Showing/ })).toBeVisible();
}

export async function openAddons(page: Page) {
  await page.goto('/admin/services/add-ons');
  await expect(page.getByRole('status').filter({ hasText: /^Showing/ })).toBeVisible();
}

export const box = (page: Page, label: string) => page.getByLabel(label, { exact: true });
export const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
export const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
/** The table row or the card of an item. */
export const row = (page: Page, name: string) =>
  page.locator('tbody tr, ul.cards > li').filter({ hasText: name });
export const count = (page: Page) => page.getByRole('status').filter({ hasText: /^Showing/ });
export const toast = (page: Page, message: string) =>
  page.getByRole('status').filter({ hasText: message });
export const save = (page: Page) => button(page, 'Save');
export const dialog = (page: Page) => page.getByRole('dialog');
