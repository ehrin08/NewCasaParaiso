import { describe, expect, it } from 'vitest';
import { noticeAlert, problemAlert } from '../../../src/app/alerts.ts';

describe('problemAlert', () => {
  it('words the request limit', () => {
    expect(problemAlert({ kind: 'rate_limited' })).toEqual({
      tone: 'error',
      lines: ['Too many requests were sent.', 'Wait a little, then try again.'],
    });
  });

  it('words a network failure or service down', () => {
    expect(problemAlert({ kind: 'unavailable' }).lines).toEqual([
      'This service is not available right now.',
      'Check your connection, then try again.',
    ]);
  });

  it('gives the reference code for an unexpected error, from Auth or from our API', () => {
    for (const kind of ['error', 'internal'] as const) {
      expect(problemAlert({ kind, reference: 'B-ABCD2345' }).lines).toEqual([
        'We could not complete that request.',
        'Reference code: B-ABCD2345',
      ]);
    }
  });

  it('words the sign-in, CAPTCHA and Google results', () => {
    expect(problemAlert({ kind: 'wrong_details' }).lines).toEqual([
      'The email or password is not correct.',
    ]);
    expect(problemAlert({ kind: 'inactive' }).lines).toEqual([
      'This account is inactive. Please contact an administrator.',
    ]);
    expect(problemAlert({ kind: 'captcha_failed' }).lines).toEqual([
      'The security check did not pass. Please try again.',
    ]);
    expect(problemAlert({ kind: 'google_failed' }).lines).toEqual([
      'Google sign-in could not be completed. Please try again.',
    ]);
  });
});

describe('noticeAlert', () => {
  it('words each reason for being signed out, with its tone', () => {
    expect(noticeAlert('inactivity')).toEqual({
      tone: 'info',
      lines: ['You were signed out after 120 minutes without activity. Please sign in again.'],
    });
    expect(noticeAlert('inactive')).toEqual({
      tone: 'error',
      lines: ['This account is inactive. Please contact an administrator.'],
    });
    expect(noticeAlert('ended')).toEqual({
      tone: 'info',
      lines: ['Your session has ended. Please sign in again.'],
    });
  });
});
