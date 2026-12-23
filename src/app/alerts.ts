// The words for results from the auth actions and the API (screen spec sections 2.2,
// 4, 5.4 and 5.9). Provider text never reaches these.

import type { Notice } from '../auth/session.ts';

export type Tone = 'error' | 'success' | 'info';

export interface AlertContent {
  tone: Tone;
  /** One paragraph each. */
  lines: string[];
}

export type Problem =
  | { kind: 'rate_limited' }
  | { kind: 'unavailable' }
  /** `error` comes from the auth actions, `internal` from the API. */
  | { kind: 'error' | 'internal'; reference: string }
  | { kind: 'wrong_details' }
  | { kind: 'inactive' }
  | { kind: 'captcha_failed' }
  | { kind: 'google_failed' };

const INACTIVE = 'This account is inactive. Please contact an administrator.';

function problemLines(problem: Problem): string[] {
  switch (problem.kind) {
    case 'rate_limited':
      return ['Too many requests were sent.', 'Wait a little, then try again.'];
    case 'unavailable':
      return ['This service is not available right now.', 'Check your connection, then try again.'];
    case 'error':
    case 'internal':
      return ['We could not complete that request.', `Reference code: ${problem.reference}`];
    case 'wrong_details':
      return ['The email or password is not correct.'];
    case 'inactive':
      return [INACTIVE];
    case 'captcha_failed':
      return ['The security check did not pass. Please try again.'];
    case 'google_failed':
      return ['Google sign-in could not be completed. Please try again.'];
  }
}

export const problemAlert = (problem: Problem): AlertContent => ({
  tone: 'error',
  lines: problemLines(problem),
});

const NOTICES: Record<Notice, AlertContent> = {
  inactivity: {
    tone: 'info',
    lines: ['You were signed out after 120 minutes without activity. Please sign in again.'],
  },
  inactive: { tone: 'error', lines: [INACTIVE] },
  ended: { tone: 'info', lines: ['Your session has ended. Please sign in again.'] },
};

export const noticeAlert = (notice: Notice): AlertContent => NOTICES[notice];
