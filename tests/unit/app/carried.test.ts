// The emails carried between screens are forgotten when the person changes.
import { describe, expect, test } from 'vitest';
import {
  carriedCheckEmail,
  carriedForgotEmail,
  carryCheckEmail,
  carryForgotEmail,
  cooldownUntil,
  forgetOnLeaving,
  forgetOnSignInOrOut,
  startCooldown,
} from '../../../src/app/carried.ts';
import { openTab, session, SharedStorage, signedInTab } from '../auth/fakes.ts';

const carry = () => {
  carryCheckEmail({ email: 'ana@example.com', from: 'sign_up' });
  carryForgotEmail('ana@example.com');
};
const expectForgotten = () => {
  expect(carriedCheckEmail()).toBeNull();
  expect(carriedForgotEmail()).toBe('');
};

describe('carried emails', () => {
  test('are forgotten when someone signs in', async () => {
    const tab = openTab();
    tab.controller.start();
    forgetOnSignInOrOut(tab.controller);
    carry();
    await tab.controller.handOver(session());
    expectForgotten();
  });

  test('are forgotten when someone signs out', async () => {
    const tab = await signedInTab();
    forgetOnSignInOrOut(tab.controller);
    carry();
    await tab.controller.signOut();
    expectForgotten();
  });

  test('are forgotten when another tab signs in', async () => {
    const shared = new SharedStorage();
    const here = openTab(shared);
    const there = openTab(shared, here.clock);
    here.controller.start();
    there.controller.start();
    forgetOnSignInOrOut(here.controller);
    carry();
    await there.controller.handOver(session());
    expectForgotten();
  });

  test('stay when only a notice is dismissed', async () => {
    const tab = await signedInTab();
    await tab.controller.end('ended');
    forgetOnSignInOrOut(tab.controller);
    carry();
    tab.controller.dismissNotice();
    expect(carriedForgotEmail()).toBe('ana@example.com');
  });
});

describe('leaving the screen an email was carried to', () => {
  test('forgets that email and no other', () => {
    carry();
    forgetOnLeaving('/check-email', '/forgot-password');
    expect(carriedCheckEmail()).toBeNull();
    expect(carriedForgotEmail()).toBe('ana@example.com');
    forgetOnLeaving('/forgot-password', '/sign-in');
    expect(carriedForgotEmail()).toBe('');
  });

  test('keeps it while arriving, staying, or moving between other screens', () => {
    carry();
    forgetOnLeaving('/sign-up', '/check-email');
    forgetOnLeaving('/check-email', '/check-email');
    forgetOnLeaving('/sign-in', '/forgot-password');
    expect(carriedCheckEmail()).not.toBeNull();
    expect(carriedForgotEmail()).toBe('ana@example.com');
  });
});

describe('the wait before another email', () => {
  test('is kept for each action, for 60 seconds', () => {
    startCooldown('resend', 1_000);
    expect(cooldownUntil('resend')).toBe(61_000);
    expect(cooldownUntil('recover')).toBe(0);
  });

  test('is forgotten on sign-in and sign-out', async () => {
    const tab = openTab();
    tab.controller.start();
    forgetOnSignInOrOut(tab.controller);
    startCooldown('resend', 1_000);
    startCooldown('recover', 1_000);
    await tab.controller.handOver(session());
    expect([cooldownUntil('resend'), cooldownUntil('recover')]).toEqual([0, 0]);
    startCooldown('recover', 1_000);
    await tab.controller.signOut();
    expect(cooldownUntil('recover')).toBe(0);
  });
});
