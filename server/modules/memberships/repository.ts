import type { PoolClient } from 'pg';
import type { Role, Roster } from '../../../shared/contracts.js';

export async function addMember(db: PoolClient, accountId: string, userId: string, role: Role) {
  await db.query(`INSERT INTO memberships (account_id, user_id, role) VALUES ($1, $2, $3)
    ON CONFLICT (account_id, user_id) DO NOTHING`, [accountId, userId, role]);
}

export async function listMembers(db: PoolClient, accountId: string) {
  return (await db.query<Roster['members'][number]>(`
    SELECT u.id, u.display_name AS "displayName", m.role FROM memberships m JOIN users u ON u.id = m.user_id
    WHERE m.account_id = $1 ORDER BY u.display_name, u.id`, [accountId])).rows;
}

export async function findMember(db: PoolClient, accountId: string, userId: string) {
  return (await db.query<{ role: Role }>('SELECT role FROM memberships WHERE account_id = $1 AND user_id = $2', [accountId, userId])).rows[0];
}

export async function hasOtherOwner(db: PoolClient, accountId: string, userId: string) {
  return (await db.query("SELECT 1 FROM memberships WHERE account_id = $1 AND role = 'owner' AND user_id <> $2 LIMIT 1", [accountId, userId])).rows.length > 0;
}

export async function setRole(db: PoolClient, accountId: string, userId: string, role: Role) {
  await db.query('UPDATE memberships SET role = $3 WHERE account_id = $1 AND user_id = $2', [accountId, userId, role]);
}

export async function remove(db: PoolClient, accountId: string, userId: string) {
  await db.query('DELETE FROM memberships WHERE account_id = $1 AND user_id = $2', [accountId, userId]);
}
