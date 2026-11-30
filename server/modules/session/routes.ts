import { Router } from 'express';
import type { Handlers } from '../../http.js';
import { bootstrap } from './service.js';

export function sessionRoutes({ authenticated }: Handlers) {
  const router = Router();
  router.post('/session', authenticated((db, _req, identity) => bootstrap(db, identity)));
  return router;
}
