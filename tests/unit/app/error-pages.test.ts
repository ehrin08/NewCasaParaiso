import { describe, expect, it } from 'vitest';
import { errorContent, errorStatus } from '../../../src/app/error-pages.ts';

const page = (status: Parameters<typeof errorContent>[0]['status'], extra = {}) =>
  errorContent({ status, reference: 'ABCD2345', signedIn: false, ...extra });

describe('errorStatus', () => {
  it('turns each API result into its page', () => {
    expect(errorStatus('unauthenticated')).toBe(401);
    expect(errorStatus('forbidden')).toBe(403);
    expect(errorStatus('no_profile')).toBe(403);
    expect(errorStatus('not_found')).toBe(404);
    expect(errorStatus('rate_limited')).toBe(429);
    expect(errorStatus('internal')).toBe(500);
    expect(errorStatus('unavailable')).toBe(503);
  });
});

describe('errorContent', () => {
  it('has the exact headings of section 5.8', () => {
    expect(page(401).heading).toBe('Please sign in.');
    expect(page(403).heading).toBe('You do not have access to this page.');
    expect(page(404).heading).toBe('We could not find that page.');
    expect(page(429).heading).toBe('Too many requests were sent.');
    expect(page(500).heading).toBe('We could not complete that request.');
    expect(page(503).heading).toBe('This service is not available right now.');
  });

  it('has the help lines', () => {
    expect(page(401).help).toBe('Sign in to open this page.');
    expect(page(403).help).toBe('Your account cannot open it.');
    expect(page(404).help).toBe('Check the address.');
    expect(page(429).help).toBe('Wait a little, then try again.');
    expect(page(503).help).toBe('Please try again later.');
  });

  it('asks a 500 reader for the code only when the server recorded it', () => {
    expect(page(500).help).toBe(
      'Try again. If it keeps happening, tell the spa the reference code.',
    );
    expect(page(500, { reference: 'B-ABCD2345' }).help).toBe(
      'Try again. If it keeps happening, tell the spa what you were doing.',
    );
  });

  it('offers the way home that fits', () => {
    expect(page(401).actions).toEqual(['sign_in']);
    expect(page(403, { signedIn: true }).actions).toEqual(['home']);
    expect(page(404).actions).toEqual(['sign_in']);
    expect(page(404, { signedIn: true }).actions).toEqual(['home']);
    expect(page(429).actions).toEqual(['retry', 'sign_in']);
    expect(page(500, { signedIn: true }).actions).toEqual(['retry', 'home']);
    expect(page(503).actions).toEqual(['retry', 'sign_in']);
  });

  it('offers only Sign out to an account with no profile', () => {
    expect(page(403, { signedIn: true, noProfile: true }).actions).toEqual(['sign_out']);
  });
});
