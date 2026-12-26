// The opening hours on casa-test, seen from Node by the browser tests. It holds the spa's
// real hours, so what a test saves must be a change that the clean-up recognises by its
// reason, and everything else is compared before and after the run.
import type { Which } from '../../scripts/lib/catalogue-cleanup.ts';
import { realHours, removeTestHours, type RealHours } from '../../scripts/lib/hours-cleanup.ts';
import { type Db, reach } from './casa-test.ts';

export { assertSameHours } from '../../scripts/lib/hours-cleanup.ts';

/** Opens its own transaction and commits it, so `db` must be one that no test writes on. */
export const removeHours = (db: Db, which: Which) =>
  reach('removing made-up dated changes', () => removeTestHours(db, which));

export const readRealHours = (db: Db): Promise<RealHours> =>
  reach('reading the real hours', () => realHours(db));
