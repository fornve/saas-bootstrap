import { Router } from 'express';
import { z } from 'zod';
import { roles } from '../../../shared/contracts.js';
import { uuid, type Handlers } from '../../http.js';
import { session } from '../session/service.js';
import { findUser } from '../users/service.js';
import { acceptInvitation, invite, normalizeEmail, revoke } from './service.js';

const email = z.string().transform(normalizeEmail).pipe(z.email().max(254));

export function invitationRoutes({ signedIn, scoped }: Handlers) {
  const router = Router();
  const path = '/accounts/:accountId/invitations';
  router.post(path, scoped(async (db, user, req, account) => {
    const input = z.object({ email, role: z.enum(roles) }).parse(req.body);
    return invite(db, account.id, user.id, account.permissions, input.email, input.role);
  }, 201));
  router.delete(`${path}/:invitationId`, scoped((db, _user, req, account) =>
    revoke(db, account.id, uuid.parse(req.params.invitationId), account.permissions), 204));
  // Invitees need not be members yet; the verified token email authorizes acceptance.
  router.post(`${path}/:invitationId/accept`, signedIn(async (db, user, req, identity) => {
    await acceptInvitation(db, user.id, identity, uuid.parse(req.params.accountId), uuid.parse(req.params.invitationId));
    return session(db, identity, (await findUser(db, identity.uid))!);
  }));
  return router;
}
