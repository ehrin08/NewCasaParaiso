import { describe, expect, it } from 'vitest';
import { asksToStay, flagAfterBack, guestAccess, homeAccess, rootAccess } from '../../../src/app/access.ts';
import type { AuthState } from '../../../src/auth/session.ts';

const loading: AuthState = { status: 'loading' };
const signedIn: AuthState = { status: 'signed_in' };
const signedOut: AuthState = { status: 'signed_out', notice: null, checkEmail: null };
const idle: AuthState = { status: 'signed_out', notice: 'inactivity', checkEmail: null };
const unverified: AuthState = { status: 'signed_out', notice: null, checkEmail: 'a@b.co' };

describe("Back from Google beside another person's session", () => {
  it('brings the flag back only when Back loaded the page', () => {
    expect(flagAfterBack('id-ben', 'back_forward')).toEqual({ beside: 'id-ben' });
    for (const type of ['navigate', 'reload', undefined]) {
      expect(flagAfterBack('id-ben', type)).toBeNull();
    }
  });
  it('has nothing to bring back without the marker', () => {
    expect(flagAfterBack(null, 'back_forward')).toBeNull();
  });
});

describe('the root address', () => {
  it('waits while the app checks who is signed in', () => {
    expect(rootAccess(loading)).toBe('loading');
  });
  it('goes home when signed in, otherwise to Sign in or Check your email', () => {
    expect(rootAccess(signedIn)).toBe('go_home');
    expect(rootAccess(signedOut)).toBe('go_sign_in');
    expect(rootAccess(unverified)).toBe('go_check_email');
  });
});

describe('sign-in, sign-up and the other signed-out screens', () => {
  it('shows no form while loading', () => {
    expect(guestAccess(loading)).toBe('loading');
  });
  it('sends a signed-in person home', () => {
    expect(guestAccess(signedIn)).toBe('go_home');
  });
  it('shows the screen when signed out, with or without a notice', () => {
    expect(guestAccess(signedOut)).toBe('allow');
    expect(guestAccess(idle)).toBe('allow');
  });
  it('goes to Check your email when the session asks for it', () => {
    expect(guestAccess(unverified)).toBe('go_check_email');
  });
});

describe('a person a link screen refused, beside another signed-in session', () => {
  it('still sees the screen they were sent to', () => {
    expect(guestAccess(signedIn, true)).toBe('allow');
  });
  it('changes nothing for the other states', () => {
    expect(guestAccess(loading, true)).toBe('loading');
    expect(guestAccess(unverified, true)).toBe('go_check_email');
  });
  it('is told apart by the history state', () => {
    expect(asksToStay({ stay: true })).toBe(true);
    expect(asksToStay(null)).toBe(false);
    expect(asksToStay({ stay: 'yes' })).toBe(false);
    expect(asksToStay({ google: { kind: 'inactive' } })).toBe(false);
  });
});

describe('home addresses', () => {
  it('shows nothing protected while loading', () => {
    expect(homeAccess(loading, false)).toBe('loading');
  });
  it('lets a signed-in person ask the server for the page', () => {
    expect(homeAccess(signedIn, false)).toBe('allow');
  });
  it('gives a signed-out visitor the 401 page', () => {
    expect(homeAccess(signedOut, false)).toBe('unauthenticated');
  });
  it('goes to Sign in after signing out on the page, here or in another tab', () => {
    expect(homeAccess(signedOut, true)).toBe('go_sign_in');
  });
  it('goes to Sign in when there is a notice to show', () => {
    expect(homeAccess(idle, false)).toBe('go_sign_in');
    expect(homeAccess({ ...idle, notice: 'inactive' }, true)).toBe('go_sign_in');
  });
  it('goes to Check your email when the session asks for it', () => {
    expect(homeAccess(unverified, true)).toBe('go_check_email');
  });
});
