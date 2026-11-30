import type { PoolClient } from 'pg';
import type { Bootstrap, Session } from '../../../shared/contracts.js';
import type { Identity } from '../../infrastructure/auth/firebase.js';
import { createAccount, listAccounts } from '../accounts/service.js';
import { acceptInvitation, pendingFor } from '../invitations/service.js';
import { registerUser, setInvitationChoice, type User } from '../users/service.js';

export async function session(db: PoolClient, identity: Identity, user: User): Promise<Session> {
  const accounts = await listAccounts(db, user.id);
  return {
    user: { id: user.id, displayName: user.display_name, email: identity.email, emailVerified: identity.emailVerified },
    accounts,
    activeAccountId: accounts.find(account => account.id === user.last_account_id)?.id ?? accounts[0]?.id ?? null,
    invitations: await pendingFor(db, identity),
  };
}

export async function bootstrap(db: PoolClient, identity: Identity): Promise<Bootstrap> {
  const { user, created } = await registerUser(db, identity);
  if (created) {
    user.last_account_id = await createAccount(db, user.id, 'My account');
    const pending = await pendingFor(db, identity);
    if (pending.length === 1) {
      const invitation = pending[0];
      // The invitation may have been revoked while we waited for the account lock.
      if (await acceptInvitation(db, user.id, identity, invitation.accountId, invitation.id, true)) {
        user.last_account_id = invitation.accountId;
      }
    } else if (pending.length > 1) {
      await setInvitationChoice(db, user.id, true);
      user.invitation_choice_pending = true;
    }
  }
  const result = await session(db, identity, user);
  return { ...result, chooseInvitation: user.invitation_choice_pending && result.invitations.length > 1 };
}
