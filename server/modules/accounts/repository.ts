import type { PoolClient } from 'pg';
import type { Role } from '../../../shared/contracts.js';

export async function insert(db: PoolClient, name: string) {
  return (await db.query<{ id: string }>('INSERT INTO accounts (name) VALUES ($1) RETURNING id', [name])).rows[0].id;
}

export async function rename(db: PoolClient, accountId: string, name: string) {
  await db.query('UPDATE accounts SET name = $1 WHERE id = $2', [name, accountId]);
}

export async function lockAccount(db: PoolClient, accountId: string) {
  return (await db.query('SELECT id FROM accounts WHERE id = $1 FOR UPDATE', [accountId])).rowCount === 1;
}

export async function findForMember(db: PoolClient, accountId: string, userId: string) {
  return (await db.query<{ id: string; name: string; role: Role }>(`
    SELECT a.id, a.name, m.role FROM memberships m JOIN accounts a ON a.id = m.account_id
    WHERE m.account_id = $1 AND m.user_id = $2`, [accountId, userId])).rows[0];
}

export async function listForMember(db: PoolClient, userId: string) {
  return (await db.query<{ id: string; name: string; role: Role }>(`
    SELECT a.id, a.name, m.role FROM memberships m JOIN accounts a ON a.id = m.account_id
    WHERE m.user_id = $1 ORDER BY a.created_at, a.id`, [userId])).rows;
}
