import { Router } from 'express';
import { z } from 'zod';
import { name, type Handlers } from '../../http.js';
import { setActive } from '../users/service.js';
import { createAccount, renameAccount } from './service.js';

export function accountRoutes({ signedIn, scoped }: Handlers) {
  const router = Router();
  router.post('/accounts', signedIn(async (db, user, req) => ({
    id: await createAccount(db, user.id, z.object({ name }).parse(req.body).name),
  }), 201));
  router.get('/accounts/:accountId', scoped(async (_db, _user, _req, account) => account));
  router.patch('/accounts/:accountId', scoped(async (db, _user, req, account) => {
    await renameAccount(db, account, z.object({ name }).parse(req.body).name);
  }, 204));
  router.post('/accounts/:accountId/activate', scoped((db, user, _req, account) => setActive(db, user.id, account.id), 204));
  return router;
}
