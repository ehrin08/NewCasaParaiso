import type { Page } from '@playwright/test';
import { asAdmin, box, button, DESKTOP, openServices, save } from './catalogue-helpers.ts';
import { expect, expectNoSession, heading, person, signIn, test } from './stand-ins.ts';

test.use({ viewport: DESKTOP });

async function editing(page: Page) {
  await asAdmin(page);
  await page.goto('/admin/services/edit/gaia-touch');
  await box(page, 'Name').fill('Typed but not saved');
  const asked: string[] = [];
  page.on('dialog', (shown) => {
    asked.push(shown.type());
    void shown.dismiss();
  });
  return asked;
}

test('C-32 idle while editing: Sign in with its notice, nothing saved, no prompt', async ({
  page,
  world,
}) => {
  await page.clock.install();
  const asked = await editing(page);
  await page.clock.fastForward('02:00:30');
  await expect(page.getByText('You were signed out after 120 minutes')).toBeVisible();
  await expectNoSession(page);
  expect(world.catalogue.saves).toEqual([]);
  expect(asked).toEqual([]);
});

test('a session that ends during a save saves nothing', async ({ page, world }) => {
  await editing(page);
  world.apiFault = { status: 401, code: 'unauthenticated' };
  await save(page).click();
  await expect(page.getByText('Your session has ended. Please sign in again.')).toBeVisible();
  expect(world.catalogue.saves).toEqual([]);
});

test('switched off during a save: the inactive notice', async ({ page, world }) => {
  await editing(page);
  world.add(person('admin', { status: 'inactive' }));
  await save(page).click();
  await expect(page.getByRole('alert')).toContainText('This account is inactive.');
  expect(world.catalogue.saves).toEqual([]);
});

test('role changed during a save: the 403 page, and no prompt', async ({ page, world }) => {
  const asked = await editing(page);
  world.add(person('admin', { role: 'receptionist' }));
  await save(page).click();
  await expect(heading(page, 'You do not have access to this page.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Services' })).toHaveCount(0);
  expect(world.catalogue.saves).toEqual([]);
  await page.getByRole('link', { name: 'Go to my home page' }).click();
  await expect(heading(page, 'Reception Today')).toBeVisible();
  expect(asked).toEqual([]);
});

test('role changed during a switch: the 403 page', async ({ page, world }) => {
  await asAdmin(page);
  await openServices(page);
  world.add(person('admin', { role: 'receptionist' }));
  await button(page, 'Switch off GAIA TOUCH').click();
  await button(page, 'Switch off').click();
  await expect(heading(page, 'You do not have access to this page.')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('signing out in another tab moves this one', async ({ page, context }) => {
  await editing(page);
  const other = await context.newPage();
  await other.goto('/admin');
  await other.getByRole('button', { name: 'Sign out' }).click();
  await expect(heading(page, 'Welcome to Casa Paraiso')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveCount(0);
});

test('someone else signs in, in another tab: the old form is neither shown nor saved', async ({
  page,
  context,
  world,
}) => {
  await editing(page);
  world.add(person('admin', { email: 'second@casa-test.invalid', name: 'Second Admin' }));
  const other = await context.newPage();
  await other.goto('/admin');
  await other.getByRole('button', { name: 'Sign out' }).click();
  await signIn(other, world.accounts.get('second@casa-test.invalid')!);
  await page.bringToFront();
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveCount(0);
  expect(world.catalogue.saves).toEqual([]);
});

test('a person who replaces another without a sign-out gets a fresh form', async ({
  page,
  context,
  world,
}) => {
  await editing(page);
  const second = world.add(
    person('admin', { email: 'second@casa-test.invalid', name: 'Second Admin' }),
  );
  const other = await context.newPage();
  await other.goto('/admin');
  await other.evaluate(
    (session) => localStorage.setItem('casa.auth', session),
    JSON.stringify(world.session(second.email)),
  );
  await expect(page.getByText('Second Admin')).toBeVisible();
  await expect(box(page, 'Name')).toHaveValue('GAIA TOUCH');
  expect(world.catalogue.saves).toEqual([]);
});
