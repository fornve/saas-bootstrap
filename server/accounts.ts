import type { PoolClient } from 'pg';
import type { Permissions, Role, Roster } from '../shared/contracts.js';
import { HttpError, requireAccess } from './errors.js';
import { permissions } from './permissions.js';
import { lockAccount } from './session.js';

export async function accountAccess(db: PoolClient, accountId: string, userId: string, write: boolean) {
  // All writes to existing accounts lock the same row before reading current permissions.
  if (write) requireAccess(await lockAccount(db, accountId));
  const account = (await db.query<{ id: string; name: string; role: Role }>(`
    SELECT a.id, a.name, m.role FROM memberships m JOIN accounts a ON a.id = m.account_id
    WHERE m.account_id = $1 AND m.user_id = $2`, [accountId, userId])).rows[0];
  requireAccess(account);
  return { ...account, permissions: permissions(account.role) };
}

export async function roster(db: PoolClient, accountId: string, access: Permissions): Promise<Roster> {
  const members = (await db.query<Roster['members'][number]>(`
    SELECT u.id, u.display_name AS "displayName", m.role FROM memberships m JOIN users u ON u.id = m.user_id
    WHERE m.account_id = $1 ORDER BY u.display_name, u.id`, [accountId])).rows;
  const invitations = access.inviteRoles.length === 0 ? [] : (await db.query<Roster['invitations'][number]>(`
    SELECT id, email, role FROM invitations WHERE account_id = $1 AND status = 'pending' ORDER BY created_at, id`, [accountId])).rows;
  return { members, invitations };
}

export async function changeMembership(
  db: PoolClient, accountId: string, actorId: string, memberId: string, access: Permissions,
  action: { kind: 'role'; role: Role } | { kind: 'remove' } | { kind: 'leave' },
) {
  const member = (await db.query<{ role: Role }>('SELECT role FROM memberships WHERE account_id = $1 AND user_id = $2', [accountId, memberId])).rows[0];
  if (!member) throw new HttpError(404, 'Nie znaleziono członka.');
  if (action.kind === 'leave') requireAccess(actorId === memberId);
  else requireAccess(access.manageRoles.includes(member.role) && (action.kind !== 'role' || access.manageRoles.includes(action.role)));
  if (member.role === 'owner' && (action.kind !== 'role' || action.role !== 'owner')) {
    const { rows } = await db.query("SELECT 1 FROM memberships WHERE account_id = $1 AND role = 'owner' AND user_id <> $2 LIMIT 1", [accountId, memberId]);
    if (!rows.length) throw new HttpError(409, 'Account musi mieć co najmniej jednego ownera.');
  }
  if (action.kind === 'role') await db.query('UPDATE memberships SET role = $3 WHERE account_id = $1 AND user_id = $2', [accountId, memberId, action.role]);
  else await db.query('DELETE FROM memberships WHERE account_id = $1 AND user_id = $2', [accountId, memberId]);
}

export async function invite(db: PoolClient, accountId: string, actorId: string, access: Permissions, email: string, role: Role) {
  requireAccess(access.inviteRoles.includes(role));
  const result = await db.query<{ id: string }>(`
    INSERT INTO invitations (account_id, email, role, invited_by) VALUES ($1, $2, $3, $4)
    ON CONFLICT (account_id, email) WHERE status = 'pending' DO NOTHING RETURNING id`, [accountId, email, role, actorId]);
  if (!result.rowCount) throw new HttpError(409, 'Ten adres ma już oczekujące zaproszenie.');
  return result.rows[0];
}

export async function revoke(db: PoolClient, accountId: string, id: string, access: Permissions) {
  const invitation = (await db.query<{ role: Role }>(`
    SELECT role FROM invitations WHERE account_id = $1 AND id = $2 AND status = 'pending'`, [accountId, id])).rows[0];
  if (!invitation) throw new HttpError(404, 'Nie znaleziono oczekującego zaproszenia.');
  requireAccess(access.inviteRoles.includes(invitation.role));
  await db.query("UPDATE invitations SET status = 'revoked' WHERE account_id = $1 AND id = $2", [accountId, id]);
}
