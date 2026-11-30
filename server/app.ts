import express from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import type { VerifyToken } from './infrastructure/auth/firebase.js';
import { isReady } from './infrastructure/database/readiness.js';
import { errorResponse, HttpError } from './errors.js';
import { createHandlers } from './http.js';
import { accountRoutes } from './modules/accounts/routes.js';
import { invitationRoutes } from './modules/invitations/routes.js';
import { membershipRoutes } from './modules/memberships/routes.js';
import { sessionRoutes } from './modules/session/routes.js';
import { userRoutes } from './modules/users/routes.js';

export function app(pool: Pool, verify: VerifyToken) {
  const api = express();
  api.disable('x-powered-by');
  api.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.get('/api/ready', async (_req, res) => {
    const ready = await isReady(pool);
    res.status(ready ? 200 : 503).json({ ready });
  });
  api.use('/api', express.json({ limit: '16kb' }));

  const handlers = createHandlers(pool, verify);
  api.use('/api', sessionRoutes(handlers), userRoutes(handlers), accountRoutes(handlers), membershipRoutes(handlers), invitationRoutes(handlers));

  api.use((_req, res) => { res.status(404).json(errorResponse('notFound')); });
  const onError: express.ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof HttpError) res.status(error.status).json(errorResponse(error.code));
    else if (error instanceof z.ZodError || error?.type === 'entity.parse.failed') res.status(400).json(errorResponse('invalidRequest'));
    else if (error?.type === 'entity.too.large') res.status(413).json(errorResponse('requestTooLarge'));
    else {
      console.error('API error', error instanceof Error ? error.name : typeof error, error?.code);
      res.status(500).json(errorResponse('serverError'));
    }
  };
  api.use(onError);
  return api;
}
