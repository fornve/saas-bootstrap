import { Router } from 'express';
import { z } from 'zod';
import { roles } from '../../../shared/contracts.js';
import { uuid, type Handlers } from '../../http.js';
import { visibleInvitations } from '../invitations/service.js';
import { changeMembership, listMembers } from './service.js';

export function membershipRoutes({ scoped }: Handlers) {
  const router = Router();
  const path = '/accounts/:accountId';
  router.get(`${path}/members`, scoped(async (db, _user, _req, account) => ({
    members: await listMembers(db, account.id),
    invitations: await visibleInvitations(db, account.id, account.permissions),
  })));
  router.patch(`${path}/members/:memberId`, scoped(async (db, user, req, account) => {
    const { role } = z.object({ role: z.enum(roles) }).parse(req.body);
    await changeMembership(db, account.id, user.id, uuid.parse(req.params.memberId), account.permissions, { kind: 'role', role });
  }, 204));
  router.delete(`${path}/members/:memberId`, scoped((db, user, req, account) =>
    changeMembership(db, account.id, user.id, uuid.parse(req.params.memberId), account.permissions, { kind: 'remove' }), 204));
  router.post(`${path}/leave`, scoped((db, user, _req, account) =>
    changeMembership(db, account.id, user.id, user.id, account.permissions, { kind: 'leave' }), 204));
  return router;
}
