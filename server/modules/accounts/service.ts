import type { PoolClient } from 'pg';
import type { Account } from '../../../shared/contracts.js';
import { requireAccess } from '../../errors.js';
import { addMember } from '../memberships/service.js';
import { permissions } from '../memberships/permissions.js';
import { setActive } from '../users/service.js';
import * as accounts from './repository.js';

export const lockAccount = accounts.lockAccount;

export async function accountAccess(db: PoolClient, accountId: string, userId: string, write: boolean): Promise<Account> {
  // All writes lock the account before reading current membership and permissions.
  if (write) requireAccess(await accounts.lockAccount(db, accountId));
  const account = await accounts.findForMember(db, accountId, userId);
  requireAccess(account);
  return { ...account, permissions: permissions(account.role) };
}

export async function listAccounts(db: PoolClient, userId: string): Promise<Account[]> {
  return (await accounts.listForMember(db, userId)).map(account => ({ ...account, permissions: permissions(account.role) }));
}

export async function createAccount(db: PoolClient, userId: string, name: string) {
  const id = await accounts.insert(db, name);
  await addMember(db, id, userId, 'owner');
  await setActive(db, userId, id);
  return id;
}

export async function renameAccount(db: PoolClient, account: Account, name: string) {
  requireAccess(account.permissions.editAccount);
  await accounts.rename(db, account.id, name);
}
