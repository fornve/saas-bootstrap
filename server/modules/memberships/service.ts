import type { PoolClient } from 'pg';
import type { Permissions, Role } from '../../../shared/contracts.js';
import { HttpError, requireAccess } from '../../errors.js';
import * as members from './repository.js';

export const addMember = members.addMember;
export const listMembers = members.listMembers;

// The caller must hold the account lock before reading permissions and changing membership.
export async function changeMembership(
  db: PoolClient, accountId: string, actorId: string, memberId: string, access: Permissions,
  action: { kind: 'role'; role: Role } | { kind: 'remove' } | { kind: 'leave' },
) {
  const member = await members.findMember(db, accountId, memberId);
  if (!member) throw new HttpError(404, 'memberNotFound');
  if (action.kind === 'leave') requireAccess(actorId === memberId);
  else requireAccess(access.manageRoles.includes(member.role) && (action.kind !== 'role' || access.manageRoles.includes(action.role)));
  if (member.role === 'owner' && (action.kind !== 'role' || action.role !== 'owner')) {
    if (!await members.hasOtherOwner(db, accountId, memberId)) throw new HttpError(409, 'lastOwner');
  }
  if (action.kind === 'role') await members.setRole(db, accountId, memberId, action.role);
  else await members.remove(db, accountId, memberId);
}
