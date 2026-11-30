import type { Request, RequestHandler } from 'express';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import type { Account } from '../shared/contracts.js';
import type { Identity, VerifyToken } from './infrastructure/auth/firebase.js';
import { transaction } from './infrastructure/database/connection.js';
import { HttpError } from './errors.js';
import { accountAccess } from './modules/accounts/service.js';
import { findUser, type User } from './modules/users/service.js';

export const uuid = z.uuid();
export const name = z.string().trim().min(1).max(100);

type AuthenticatedAction = (db: PoolClient, req: Request, identity: Identity) => Promise<unknown>;
type SignedInAction = (db: PoolClient, user: User, req: Request, identity: Identity) => Promise<unknown>;
type ScopedAction = (db: PoolClient, user: User, req: Request, account: Account) => Promise<unknown>;

// Owns the request transaction. Module services and repositories share this client.
export function createHandlers(pool: Pool, verify: VerifyToken) {
  function authenticated(run: AuthenticatedAction, status = 200): RequestHandler {
    return async (req, res) => {
      const match = /^Bearer (\S+)$/i.exec(req.get('authorization') ?? '');
      if (!match) throw new HttpError(401, 'signInRequired');
      let identity: Identity;
      try { identity = await verify(match[1]); }
      catch { throw new HttpError(401, 'invalidToken'); }
      const result = await transaction(pool, db => run(db, req, identity), req.method === 'GET' || req.method === 'HEAD');
      if (status === 204) res.sendStatus(204);
      else res.status(status).json(result);
    };
  }

  function signedIn(run: SignedInAction, status = 200): RequestHandler {
    return authenticated(async (db, req, identity) => {
      const user = await findUser(db, identity.uid);
      if (!user) throw new HttpError(409, 'sessionRequired');
      return run(db, user, req, identity);
    }, status);
  }

  function scoped(run: ScopedAction, status = 200): RequestHandler {
    return signedIn(async (db, user, req) => {
      const account = await accountAccess(db, uuid.parse(req.params.accountId), user.id, req.method !== 'GET' && req.method !== 'HEAD');
      return run(db, user, req, account);
    }, status);
  }

  return { authenticated, signedIn, scoped };
}

export type Handlers = ReturnType<typeof createHandlers>;
