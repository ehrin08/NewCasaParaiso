// What one screen leaves for another: an email, and the wait before another email.
// Kept in memory only: never in the address, the history entry or browser storage, so
// a reload forgets it.

import type { SessionController } from '../auth/session.ts';

export interface CheckEmail {
  email: string;
  from: 'sign_up' | 'sign_in';
}

let checkEmail: CheckEmail | null = null;
let forgotEmail = '';

const WAIT_MS = 60_000;
export type EmailAction = 'resend' | 'recover';
const cooldowns: Record<EmailAction, number> = { resend: 0, recover: 0 };

/** Starts the 60 seconds and returns when they end. */
export function startCooldown(action: EmailAction, now: number): number {
  return (cooldowns[action] = now + WAIT_MS);
}
/** When the wait ends; 0 when there has been none. */
export const cooldownUntil = (action: EmailAction) => cooldowns[action];

/** An email is for one visit of its screen: Back must not show it to the next person. */
export function forgetOnLeaving(from: string, to: string) {
  if (from === to) return;
  if (from === '/check-email') checkEmail = null;
  if (from === '/forgot-password') forgotEmail = '';
}

export function carryCheckEmail(next: CheckEmail) {
  checkEmail = next;
}
export const carriedCheckEmail = () => checkEmail;

/** From Sign in's "Forgot password?" link. */
export function carryForgotEmail(email: string) {
  forgotEmail = email;
}
export const carriedForgotEmail = () => forgotEmail;

/**
 * Forgets all of it when someone signs in or out, in this tab or another: the next
 * person must not be shown it. Runs as the session changes, before any screen is redrawn.
 */
export function forgetOnSignInOrOut(
  session: Pick<SessionController, 'getState' | 'subscribe'>,
): () => void {
  const who = () => {
    const state = session.getState();
    return state.status === 'signed_in' ? `in ${state.userId}` : state.status;
  };
  let before = who();
  return session.subscribe(() => {
    const now = who();
    if (now === before) return;
    before = now;
    checkEmail = null;
    forgotEmail = '';
    cooldowns.resend = 0;
    cooldowns.recover = 0;
  });
}
