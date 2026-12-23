import { describe, expect, it } from 'vitest';
import {
  captchaMessage,
  googleAlert,
  homeLine,
  isGoogleErrorReturn,
  secondsLeft,
} from '../../../src/app/screens.ts';

const noon = new Date('2026-12-22T04:00:00Z');

describe('the line under each home heading', () => {
  it('joins the label and the subtitle of section 5.7', () => {
    expect(homeLine('admin', noon)).toBe('Tuesday, December 22, 2026. You are signed in.');
    expect(homeLine('reception', noon)).toBe('Tuesday, December 22, 2026. You are signed in.');
    expect(homeLine('therapist', noon)).toBe(
      'Spa specialist · Tuesday, December 22, 2026. You are signed in.',
    );
    expect(homeLine('appointments', noon)).toBe('You are signed in.');
  });
});

describe('what Sign in shows after returning from Google', () => {
  it('words each result', () => {
    expect(googleAlert({ kind: 'failed' })?.lines).toEqual([
      'Google sign-in could not be completed. Please try again.',
    ]);
    expect(googleAlert({ kind: 'inactive' })?.lines).toEqual([
      'This account is inactive. Please contact an administrator.',
    ]);
    expect(googleAlert({ kind: 'rate_limited' })?.lines[0]).toBe('Too many requests were sent.');
    expect(googleAlert({ kind: 'unavailable' })?.lines[0]).toBe(
      'This service is not available right now.',
    );
    expect(googleAlert({ kind: 'error', reference: 'B-ABCD2345' })?.lines[1]).toBe(
      'Reference code: B-ABCD2345',
    );
  });

  it('shows nothing without a known result', () => {
    for (const value of [undefined, null, 'failed', {}, { kind: 'other' }, { kind: 'error' }]) {
      expect(googleAlert(value)).toBeNull();
    }
  });
});

describe('the root address', () => {
  it('knows a late return from Google by its error parameter', () => {
    expect(isGoogleErrorReturn('?error=server_error&error_code=x')).toBe(true);
    expect(isGoogleErrorReturn('?error=')).toBe(true);
    expect(isGoogleErrorReturn('?code=abc')).toBe(false);
    expect(isGoogleErrorReturn('')).toBe(false);
  });
});

describe('the 60 second wait', () => {
  it('counts whole seconds down to nothing', () => {
    expect(secondsLeft(60_000, 0)).toBe(60);
    expect(secondsLeft(60_000, 500)).toBe(60);
    expect(secondsLeft(60_000, 59_001)).toBe(1);
    expect(secondsLeft(60_000, 60_000)).toBe(0);
    expect(secondsLeft(60_000, 90_000)).toBe(0);
  });
});

describe('the message under the security check', () => {
  const expired = 'The security check expired. Please complete it again.';
  it('says so when the token expires or the challenge fails', () => {
    expect(captchaMessage(null, 'expired')).toBe(expired);
    expect(captchaMessage(null, 'failed')).toBe(expired);
  });
  it('clears once there is a token, or the widget starts again', () => {
    expect(captchaMessage(expired, 'token')).toBeNull();
    expect(captchaMessage(expired, 'loading')).toBeNull();
    expect(captchaMessage(expired, 'unavailable')).toBeNull();
  });
  it('stays while the widget only reports that it is ready', () => {
    expect(captchaMessage(expired, 'ready')).toBe(expired);
  });
});
