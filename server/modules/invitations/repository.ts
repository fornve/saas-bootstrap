import type { PoolClient } from 'pg';
import type { Invitation, Role, Roster } from '../../../shared/contracts.js';

export async function pendingForEmail(db: PoolClient, email: string): Promise<Invitation[]> {
  return (await db.query<Invitation>(`
    SELECT i.id, i.account_id AS "accountId", a.name AS "accountName", i.role
    FROM invitations i JOIN accounts a ON a.id = i.account_id
    WHERE i.status = 'pending' AND i.email = $1 ORDER BY i.created_at, i.id`, [email])).rows;
}

export async function pendingForAccount(db: PoolClient, accountId: string) {
  return (await db.query<Roster['invitations'][number]>(`
    SELECT id, email, role FROM invitations WHERE account_id = $1 AND status = 'pending' ORDER BY created_at, id`, [accountId])).rows;
}

export async function insert(db: PoolClient, accountId: string, actorId: string, email: string, role: Role) {
  return (await db.query<{ id: string }>(`
    INSERT INTO invitations (account_id, email, role, invited_by) VALUES ($1, $2, $3, $4)
    ON CONFLICT (account_id, email) WHERE status = 'pending' DO NOTHING RETURNING id`, [accountId, email, role, actorId])).rows[0];
}

export async function findPending(db: PoolClient, accountId: string, id: string) {
  return (await db.query<{ role: Role }>(`
    SELECT role FROM invitations WHERE account_id = $1 AND id = $2 AND status = 'pending'`, [accountId, id])).rows[0];
}

export async function revoke(db: PoolClient, accountId: string, id: string) {
  await db.query("UPDATE invitations SET status = 'revoked' WHERE account_id = $1 AND id = $2", [accountId, id]);
}

export async function findForEmail(db: PoolClient, accountId: string, id: string, email: string) {
  return (await db.query<{ role: Role; status: string; accepted_by: string | null }>(`
    SELECT role, status, accepted_by FROM invitations WHERE account_id = $1 AND id = $2 AND email = $3`,
    [accountId, id, email])).rows[0];
}

export async function markAccepted(db: PoolClient, accountId: string, id: string, userId: string) {
  await db.query("UPDATE invitations SET status = 'accepted', accepted_by = $3 WHERE account_id = $1 AND id = $2", [accountId, id, userId]);
}
