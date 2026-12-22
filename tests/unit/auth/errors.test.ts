import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthUnknownError,
  AuthWeakPasswordError,
} from '@supabase/supabase-js';
import { describe, expect, test } from 'vitest';
import { mapEmailSendError, mapSignInError, newReference } from '../../../src/auth/errors.ts';

const api = (status: number, code?: string) => new AuthApiError('provider text', status, code);
const down = (status: number, message = 'provider text') =>
  new AuthRetryableFetchError(message, status);
const reference = expect.stringMatching(/^B-[A-HJ-NP-Z2-9]{8}$/);

describe('section 6 table: sign up, resend and forgot password', () => {
  const actions = ['signUp', 'resend', 'recover'] as const;

  test.each(actions)('%s: success is "sent"', (action) => {
    expect(mapEmailSendError(action, null)).toEqual({ kind: 'sent' });
  });

  const looksSent: [string, unknown][] = [
    ['email limit', api(429, 'over_email_send_rate_limit')],
    ['address not authorized', api(400, 'email_address_not_authorized')],
    ['user already exists', api(422, 'user_already_exists')],
    ['500 while sending', down(500, 'Error sending confirmation mail')],
  ];
  describe.each(actions)('%s', (action) => {
    test.each(looksSent)('%s looks like success', (_name, error) => {
      expect(mapEmailSendError(action, error)).toEqual({ kind: 'sent' });
    });

    test.each<[string, unknown, string]>([
      ['request limit', api(429, 'over_request_rate_limit'), 'rate_limited'],
      ['429 without a code', api(429), 'rate_limited'],
      ['captcha', api(400, 'captcha_failed'), 'captcha_failed'],
      ['network', down(0), 'unavailable'],
      ['502', down(502), 'unavailable'],
      ['503', down(503), 'unavailable'],
      ['504', down(504), 'unavailable'],
      ['503 with an API error class', api(503), 'unavailable'],
    ])('%s', (_name, error, kind) => {
      expect(mapEmailSendError(action, error)).toEqual({ kind });
    });

    test.each<[string, unknown]>([
      ['unknown code', api(400, 'something_new')],
      ['other 500', down(500, 'database exploded')],
      ['unknown error class', new AuthUnknownError('x', null)],
      ['a thrown value', new Error('boom')],
    ])('%s is an error with a browser reference', (_name, error) => {
      expect(mapEmailSendError(action, error)).toEqual({ kind: 'error', reference });
    });
  });

  test('an invalid address is a field message on sign up only', () => {
    const error = api(400, 'email_address_invalid');
    expect(mapEmailSendError('signUp', error)).toEqual({ kind: 'email_invalid' });
    expect(mapEmailSendError('resend', error)).toEqual({ kind: 'sent' });
    expect(mapEmailSendError('recover', error)).toEqual({ kind: 'sent' });
  });

  test('only a weak password is a password problem', () => {
    const weak = new AuthWeakPasswordError('weak', 422, ['length']);
    expect(mapEmailSendError('signUp', weak)).toEqual({ kind: 'password_rejected' });
  });

  test('validation_failed is about the email (finding 6)', () => {
    const invalid = api(400, 'validation_failed');
    expect(mapEmailSendError('signUp', invalid)).toEqual({ kind: 'email_invalid' });
    expect(mapEmailSendError('resend', invalid)).toEqual({ kind: 'sent' });
    expect(mapEmailSendError('recover', invalid)).toEqual({ kind: 'sent' });
  });

  test.each([501, 520, 524, 530, 599])('status %i is "unavailable" (finding 7)', (status) => {
    expect(mapEmailSendError('signUp', down(status))).toEqual({ kind: 'unavailable' });
    expect(mapSignInError(down(status))).toEqual({ kind: 'unavailable' });
  });
});

describe('section 6 table: sign in and confirm', () => {
  test.each<[string, unknown, string]>([
    ['wrong password or unknown email', api(400, 'invalid_credentials'), 'wrong_details'],
    ['banned', api(400, 'user_banned'), 'wrong_details'],
    ['unverified', api(400, 'email_not_confirmed'), 'email_not_confirmed'],
    ['request limit', api(429, 'over_request_rate_limit'), 'rate_limited'],
    ['429 without a code', api(429), 'rate_limited'],
    ['captcha', api(400, 'captcha_failed'), 'captcha_failed'],
    ['network', down(0), 'unavailable'],
    ['502', down(502), 'unavailable'],
    ['503', down(503), 'unavailable'],
    ['504', down(504), 'unavailable'],
  ])('%s', (_name, error, kind) => {
    expect(mapSignInError(error)).toEqual({ kind });
  });

  test.each<[string, unknown]>([
    ['500', down(500)],
    ['email limit code', api(429, 'over_email_send_rate_limit')],
    ['anything else', api(400, 'something_new')],
  ])('%s is an error with a browser reference', (_name, error) => {
    expect(mapSignInError(error)).toEqual({ kind: 'error', reference });
  });
});

test('browser references differ from each other', () => {
  expect(newReference()).not.toBe(newReference());
});
