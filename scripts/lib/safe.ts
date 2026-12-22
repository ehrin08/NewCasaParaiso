// What a script may say about an error. Text from the database or Auth can hold an email
// or a key, so only our own messages and short codes are ever printed.
import { Refused } from './guard.ts';

/** A failure with a message written by us, safe to print. */
export class Failed extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'Failed';
  }
}

const CODE = /^[A-Za-z0-9_]{1,60}$/;

export function reason(error: unknown): string {
  if (error instanceof Failed || error instanceof Refused) return error.message;
  if (typeof error !== 'object' || error === null) return 'unexpected error';
  const { code, status } = error as { code?: unknown; status?: unknown };
  if (typeof code === 'string' && CODE.test(code)) return `error ${code}`;
  if (typeof status === 'number') return `status ${status}`;
  return 'unexpected error';
}
