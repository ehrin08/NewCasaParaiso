// The one-time super admin step: design 0003, section 10; handover
// 03-rules/accounts-and-security.md, "The super admin". The email is never printed or kept.
import type { Queryable } from './queryable.ts';

/**
 * Makes the active, verified account with this email the super admin and removes its
 * customer record. No commit of its own, so a test can roll it back. Returns how many
 * profiles changed; the caller keeps the change only when that is exactly one.
 */
export async function promoteToSuperAdmin(db: Queryable, email: string): Promise<number> {
  const { rows } = await db.query(
    `update app.profiles p set role = 'super_admin'
     from auth.users u
     where u.id = p.id
       and lower(u.email) = lower($1)
       and u.email_confirmed_at is not null
       and p.is_active is true
     returning p.id`,
    [email.trim()],
  );
  if (rows.length === 1) {
    await db.query('delete from app.customers where user_id = $1', [rows[0].id]);
  }
  return rows.length;
}

export interface StepResult {
  changed: boolean;
  message: string;
}

const NOTHING: StepResult = { changed: false, message: '0 accounts changed.' };

function isSecondOwner(error: unknown): boolean {
  const { code, constraint } = error as { code?: unknown; constraint?: unknown };
  return code === '23505' && constraint === 'profiles_one_super_admin';
}

/** The whole step in one transaction. */
export async function superAdminStep(db: Queryable, email: string): Promise<StepResult> {
  if (!email.trim()) return NOTHING;
  await db.query('begin');
  try {
    const changed = await promoteToSuperAdmin(db, email);
    if (changed !== 1) {
      await db.query('rollback');
      return NOTHING;
    }
    await db.query('commit');
    return { changed: true, message: '1 account changed.' };
  } catch (error) {
    await db.query('rollback');
    if (isSecondOwner(error)) return { changed: false, message: 'There is already an owner account.' };
    throw error;
  }
}
