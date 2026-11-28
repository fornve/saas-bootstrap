import type { PoolClient } from 'pg';
import type { Account, Bootstrap, Invitation, Role, Session } from '../shared/contracts.js';
import type { Identity } from './auth.js';
import { HttpError, requireAccess } from './errors.js';
import { permissions } from './permissions.js';

export function normalizeEmail(email: string) { return email.trim().toLowerCase(); }
function verifiedEmail(identity: Identity) {
  return identity.emailVerified && identity.email ? normalizeEmail(identity.email) : null;
}

type UserRow = { id: string; display_name: string; last_account_id: string | null; invitation_choice_pending: boolean };
export async function findUser(db: PoolClient, uid: string) {
  return (await db.query<UserRow>('SELECT id, display_name, last_account_id, invitation_choice_pending FROM users WHERE firebase_uid = $1', [uid])).rows[0];
}

export async function createAccount(db: PoolClient, userId: string, name: string) {
  const { id } = (await db.query<{ id: string }>('INSERT INTO accounts (name) VALUES ($1) RETURNING id', [name])).rows[0];
  await db.query("INSERT INTO memberships (account_id, user_id, role) VALUES ($1, $2, 'owner')", [id, userId]);
  await setActive(db, userId, id);
  return id;
}

export async function setActive(db: PoolClient, userId: string, accountId: string) {
  await db.query('UPDATE users SET last_account_id = $1 WHERE id = $2', [accountId, userId]);
}

async function pendingFor(db: PoolClient, identity: Identity) {
  const email = verifiedEmail(identity);
  if (!email) return [];
  return (await db.query<Invitation>(`
    SELECT i.id, i.account_id AS "accountId", a.name AS "accountName", i.role
    FROM invitations i JOIN accounts a ON a.id = i.account_id
    WHERE i.status = 'pending' AND i.email = $1 ORDER BY i.created_at, i.id`, [email])).rows;
}

export async function session(db: PoolClient, identity: Identity, user: UserRow): Promise<Session> {
  const rows = (await db.query<Pick<Account, 'id' | 'name' | 'role'>>(`
    SELECT a.id, a.name, m.role FROM memberships m JOIN accounts a ON a.id = m.account_id
    WHERE m.user_id = $1 ORDER BY a.created_at, a.id`, [user.id])).rows;
  const accounts = rows.map(account => ({ ...account, permissions: permissions(account.role) }));
  return {
    user: { id: user.id, displayName: user.display_name, email: identity.email, emailVerified: identity.emailVerified },
    accounts,
    activeAccountId: accounts.find(account => account.id === user.last_account_id)?.id ?? accounts[0]?.id ?? null,
    invitations: await pendingFor(db, identity),
  };
}

export async function bootstrap(db: PoolClient, identity: Identity): Promise<Bootstrap> {
  const displayName = [...(identity.name?.trim() || identity.email?.split('@')[0] || 'Użytkownik')].slice(0, 100).join('');
  // A conflicting INSERT waits for the entire first registration to commit or roll back.
  const inserted = (await db.query<UserRow>(`
    INSERT INTO users (firebase_uid, display_name) VALUES ($1, $2)
    ON CONFLICT (firebase_uid) DO NOTHING RETURNING id, display_name, last_account_id, invitation_choice_pending`, [identity.uid, displayName])).rows[0];
  const user = inserted ?? await findUser(db, identity.uid);
  if (inserted) {
    user.last_account_id = await createAccount(db, user.id, 'Mój account');
    const pending = await pendingFor(db, identity);
    if (pending.length === 1) {
      const invitation = pending[0];
      // The invitation may have been revoked while we waited for the account lock.
      if (await acceptInvitation(db, user.id, identity, invitation.accountId, invitation.id, true)) {
        user.last_account_id = invitation.accountId;
      }
    } else if (pending.length > 1) {
      await db.query('UPDATE users SET invitation_choice_pending = true WHERE id = $1', [user.id]);
      user.invitation_choice_pending = true;
    }
  }
  const result = await session(db, identity, user);
  return { ...result, chooseInvitation: user.invitation_choice_pending && result.invitations.length > 1 };
}

export async function lockAccount(db: PoolClient, accountId: string) {
  return (await db.query('SELECT id FROM accounts WHERE id = $1 FOR UPDATE', [accountId])).rowCount === 1;
}

export async function acceptInvitation(
  db: PoolClient, userId: string, identity: Identity, accountId: string, invitationId: string, auto = false,
) {
  const email = verifiedEmail(identity);
  requireAccess(email);
  // Accept and revoke acquire the same account lock, before touching invitations/memberships.
  requireAccess(await lockAccount(db, accountId));
  const invitation = (await db.query<{ role: Role; status: string; accepted_by: string | null }>(`
    SELECT role, status, accepted_by FROM invitations WHERE account_id = $1 AND id = $2 AND email = $3`,
    [accountId, invitationId, email])).rows[0];
  requireAccess(invitation);
  if (invitation.status === 'accepted' && invitation.accepted_by === userId) return true;
  if (invitation.status !== 'pending') {
    if (auto) return false;
    throw new HttpError(409, 'Zaproszenie nie jest już dostępne.');
  }
  await db.query(`INSERT INTO memberships (account_id, user_id, role) VALUES ($1, $2, $3)
    ON CONFLICT (account_id, user_id) DO NOTHING`, [accountId, userId, invitation.role]);
  await db.query("UPDATE invitations SET status = 'accepted', accepted_by = $3 WHERE account_id = $1 AND id = $2", [accountId, invitationId, userId]);
  await db.query('UPDATE users SET last_account_id = $1, invitation_choice_pending = false WHERE id = $2', [accountId, userId]);
  return true;
}
