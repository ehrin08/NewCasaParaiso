// What the two email link test files share.

import type { Page } from '@playwright/test';
import { captchaReady, emailBox, expect, PASSWORD, passwordBox } from './stand-ins.ts';

export const BUSINESS = 'Casa Paraiso Body and Wellness Spa';
export const NEW_PASSWORD = 'a-brand-new-secret';
export const INVALID = 'This link is no longer valid. Request a new one.';
export const INACTIVE = 'This account is inactive. Please contact an administrator.';

export const confirmButton = (page: Page) =>
  page.getByRole('button', { name: 'Confirm email', exact: true });
export const sendAgain = (page: Page) => page.getByRole('button', { name: 'Send it again' });
export const newBox = (page: Page) => page.getByLabel('New password', { exact: true });
export const againBox = (page: Page) => page.getByLabel('Confirm new password', { exact: true });
export const saveButton = (page: Page) => page.getByRole('button', { name: 'Save password' });
export const toast = (page: Page) =>
  page.getByRole('status').filter({ hasText: 'Password updated.' });

export async function fillConfirm(page: Page, email: string, password = PASSWORD) {
  await emailBox(page).fill(email);
  await passwordBox(page).fill(password);
  await captchaReady(page);
  await confirmButton(page).click();
}

export async function save(page: Page, password = NEW_PASSWORD) {
  await newBox(page).fill(password);
  await againBox(page).fill(password);
  await saveButton(page).click();
}

export const address = (page: Page) => {
  const url = new URL(page.url());
  return url.pathname + url.search + url.hash;
};

/** As the address bar does it: only the part after "#" changes, so nothing reloads. */
export async function openInSameTab(page: Page, link: string) {
  await page.evaluate(() => ((window as unknown as { sameTab?: boolean }).sameTab = true));
  await page.goto(link);
  expect(await page.evaluate(() => (window as unknown as { sameTab?: boolean }).sameTab)).toBe(true);
}
