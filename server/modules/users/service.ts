import type { PoolClient } from 'pg';
import type { Identity } from '../../infrastructure/auth/firebase.js';
import * as users from './repository.js';

export type { User } from './repository.js';
export const findUser = users.findByUid;
export const renameUser = users.rename;
export const setActive = users.setActive;
export const setInvitationChoice = users.setInvitationChoice;

export async function registerUser(db: PoolClient, identity: Identity) {
  const displayName = [...(identity.name?.trim() || identity.email?.split('@')[0] || 'User')].slice(0, 100).join('');
  const inserted = await users.insert(db, identity.uid, displayName);
  return { user: inserted ?? (await users.findByUid(db, identity.uid))!, created: Boolean(inserted) };
}
