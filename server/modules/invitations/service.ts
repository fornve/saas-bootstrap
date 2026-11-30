import type { PoolClient } from 'pg';
import type { Permissions, Role } from '../../../shared/contracts.js';
import type { Identity } from '../../infrastructure/auth/firebase.js';
import { HttpError, requireAccess } from '../../errors.js';
import { lockAccount } from '../accounts/service.js';
import { addMember } from '../memberships/service.js';
import { setActive, setInvitationChoice } from '../users/service.js';
import * as invitations from './repository.js';

export function normalizeEmail(email: string) { return email.trim().toLowerCase(); }
function verifiedEmail(identity: Identity) {
  return identity.emailVerified && identity.email ? normalizeEmail(identity.email) : null;
}

export async function pendingFor(db: PoolClient, identity: Identity) {
  const email = verifiedEmail(identity);
  return email ? invitations.pendingForEmail(db, email) : [];
}

export async function visibleInvitations(db: PoolClient, accountId: string, access: Permissions) {
  return access.inviteRoles.length === 0 ? [] : invitations.pendingForAccount(db, accountId);
}

export async function invite(db: PoolClient, accountId: string, actorId: string, access: Permissions, email: string, role: Role) {
  requireAccess(access.inviteRoles.includes(role));
  const invitation = await invitations.insert(db, accountId, actorId, email, role);
  if (!invitation) throw new HttpError(409, 'duplicateInvitation');
  return invitation;
}

export async function revoke(db: PoolClient, accountId: string, id: string, access: Permissions) {
  const invitation = await invitations.findPending(db, accountId, id);
  if (!invitation) throw new HttpError(404, 'invitationNotFound');
  requireAccess(access.inviteRoles.includes(invitation.role));
  await invitations.revoke(db, accountId, id);
}

export async function acceptInvitation(
  db: PoolClient, userId: string, identity: Identity, accountId: string, invitationId: string, auto = false,
) {
  const email = verifiedEmail(identity);
  requireAccess(email);
  // Accept and revoke acquire the same account lock before touching invitations/memberships.
  requireAccess(await lockAccount(db, accountId));
  const invitation = await invitations.findForEmail(db, accountId, invitationId, email);
  requireAccess(invitation);
  if (invitation.status === 'accepted' && invitation.accepted_by === userId) return true;
  if (invitation.status !== 'pending') {
    if (auto) return false;
    throw new HttpError(409, 'invitationUnavailable');
  }
  await addMember(db, accountId, userId, invitation.role);
  await invitations.markAccepted(db, accountId, invitationId, userId);
  await setActive(db, userId, accountId);
  await setInvitationChoice(db, userId, false);
  return true;
}
