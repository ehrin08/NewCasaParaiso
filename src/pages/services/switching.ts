// What the dialog says when switching an item on or off is refused (catalogue screen spec,
// section 5).

import type { SaveResult } from '../../auth/api.ts';
import { problemAlert } from '../../app/alerts.ts';
import type { Kind } from './list.ts';

export const STALE = 'Someone else changed this item. Reload it and check before saving again.';

/** What the dialog's first button does. */
export type SwitchAction = 'length' | 'edit' | 'services' | 'reload' | 'retry';

export interface SwitchRefusal {
  title: string;
  message: string;
  button: string;
  action: SwitchAction;
}

export type Refusal = Exclude<
  SaveResult<unknown>,
  { kind: 'ok' | 'signed_out' | 'email_unverified' | 'unauthenticated' | 'forbidden' | 'no_profile' }
>;

export function refusedSwitch(
  target: { kind: Kind; name: string; on: boolean },
  result: Refusal,
  /** What got no good answer: the switch, or reading the list again after it. */
  asked: 'switching' | 'reading' = 'switching',
  /** An earlier answer was lost, so an earlier try may have changed the item. */
  unsure = false,
): SwitchRefusal {
  const { kind, name, on } = target;
  const cannot = `${name} cannot be switched ${on ? 'on' : 'off'}`;
  const failed = (message: string) => ({
    // After a lost answer, "stale" may be our own change: the title claims nothing.
    title:
      unsure && (result.kind === 'stale' || asked === 'reading') ? name : `${name} was not changed`,
    message,
  });

  if (result.kind === 'length_missing') {
    return {
      title: cannot,
      message:
        kind === 'service'
          ? 'Set the length before switching this on.'
          : 'Set the extra minutes before switching this on.',
      button: kind === 'service' ? 'Set the length' : 'Set the minutes',
      action: 'length',
    };
  }
  if (result.kind === 'addon_unavailable') {
    return {
      title: cannot,
      message: `Switch on ${result.names.join(', ') || 'its add-ons'} first, or remove it from this service.`,
      button: 'Edit service',
      action: 'edit',
    };
  }
  if (result.kind === 'addon_in_use') {
    return {
      title: cannot,
      message: `It is included in: ${result.names.join(', ')}. Remove it from them, or switch them off, first.`,
      button: 'Go to services',
      action: 'services',
    };
  }
  if (result.kind === 'stale') return { ...failed(STALE), button: 'Reload', action: 'reload' };
  // The answer is lost, so the switch may have happened. The title claims neither.
  if (result.kind === 'unavailable' && asked === 'switching') {
    return {
      title: name,
      message: `We could not confirm that ${name} was changed. Check your connection, then try again.`,
      button: 'Try again',
      action: 'retry',
    };
  }
  const problem =
    result.kind === 'unavailable' || result.kind === 'rate_limited'
      ? problemAlert({ kind: result.kind })
      : problemAlert({ kind: 'internal', reference: result.reference });
  return { ...failed(problem.lines.join(' ')), button: 'Try again', action: 'retry' };
}
