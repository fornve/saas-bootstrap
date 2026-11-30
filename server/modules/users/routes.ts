import { Router } from 'express';
import { z } from 'zod';
import { name, type Handlers } from '../../http.js';
import { session } from '../session/service.js';
import { renameUser } from './service.js';

export function userRoutes({ signedIn }: Handlers) {
  const router = Router();
  router.get('/me', signedIn((db, user, _req, identity) => session(db, identity, user)));
  router.patch('/me', signedIn(async (db, user, req) => {
    const { displayName } = z.object({ displayName: name }).parse(req.body);
    await renameUser(db, user.id, displayName);
  }, 204));
  return router;
}
