import type { PoolClient } from 'pg';

export type User = { id: string; display_name: string; last_account_id: string | null; invitation_choice_pending: boolean };

export async function findByUid(db: PoolClient, uid: string) {
  return (await db.query<User>('SELECT id, display_name, last_account_id, invitation_choice_pending FROM users WHERE firebase_uid = $1', [uid])).rows[0];
}

export async function insert(db: PoolClient, uid: string, displayName: string) {
  // A conflicting INSERT waits for the entire first registration to commit or roll back.
  return (await db.query<User>(`
    INSERT INTO users (firebase_uid, display_name) VALUES ($1, $2)
    ON CONFLICT (firebase_uid) DO NOTHING RETURNING id, display_name, last_account_id, invitation_choice_pending`, [uid, displayName])).rows[0];
}

export async function rename(db: PoolClient, userId: string, displayName: string) {
  await db.query('UPDATE users SET display_name = $1 WHERE id = $2', [displayName, userId]);
}

export async function setActive(db: PoolClient, userId: string, accountId: string) {
  await db.query('UPDATE users SET last_account_id = $1 WHERE id = $2', [accountId, userId]);
}

export async function setInvitationChoice(db: PoolClient, userId: string, pending: boolean) {
  await db.query('UPDATE users SET invitation_choice_pending = $2 WHERE id = $1', [userId, pending]);
}
