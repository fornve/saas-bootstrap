import express, { type Request, type RequestHandler } from 'express';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { roles } from '../shared/contracts.js';
import { accountAccess, changeMembership, invite, revoke, roster } from './accounts.js';
import type { Identity, VerifyToken } from './auth.js';
import { transaction } from './db.js';
import { HttpError, requireAccess } from './errors.js';
import { acceptInvitation, bootstrap, createAccount, findUser, normalizeEmail, session, setActive } from './session.js';

type User = NonNullable<Awaited<ReturnType<typeof findUser>>>;
const uuid = z.uuid();
const name = z.string().trim().min(1).max(100);
const email = z.string().transform(normalizeEmail).pipe(z.email().max(254));

export function app(pool: Pool, verify: VerifyToken) {
  const api = express();
  api.disable('x-powered-by');
  api.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.get('/api/ready', async (_req, res) => {
    try {
      await pool.query('SELECT 1 FROM schema_migrations LIMIT 1');
      res.json({ ready: true });
    } catch { res.status(503).json({ ready: false }); }
  });
  api.use('/api', express.json({ limit: '16kb' }));

  async function authenticate(req: Request): Promise<Identity> {
    const match = /^Bearer (\S+)$/i.exec(req.get('authorization') ?? '');
    if (!match) throw new HttpError(401, 'Zaloguj się, aby kontynuować.');
    try { return await verify(match[1]); }
    catch { throw new HttpError(401, 'Nie można zweryfikować sesji Firebase.'); }
  }

  api.post('/api/session', async (req, res) => {
    const identity = await authenticate(req);
    res.json(await transaction(pool, db => bootstrap(db, identity)));
  });

  function signedIn(run: (db: PoolClient, user: User, req: Request, identity: Identity) => Promise<unknown>, status = 200): RequestHandler {
    return async (req, res) => {
      const identity = await authenticate(req);
      const result = await transaction(pool, async db => {
        const user = await findUser(db, identity.uid);
        if (!user) throw new HttpError(409, 'Najpierw zainicjuj sesję.');
        return run(db, user, req, identity);
      }, req.method === 'GET' || req.method === 'HEAD');
      if (status === 204) res.sendStatus(204);
      else res.status(status).json(result);
    };
  }

  function scoped(run: (db: PoolClient, user: User, req: Request, account: Awaited<ReturnType<typeof accountAccess>>) => Promise<unknown>, status = 200) {
    return signedIn(async (db, user, req) => {
      const account = await accountAccess(db, uuid.parse(req.params.accountId), user.id, req.method !== 'GET' && req.method !== 'HEAD');
      return run(db, user, req, account);
    }, status);
  }

  api.get('/api/me', signedIn((db, user, _req, identity) => session(db, identity, user)));
  api.patch('/api/me', signedIn(async (db, user, req) => {
    const { displayName } = z.object({ displayName: name }).parse(req.body);
    await db.query('UPDATE users SET display_name = $1 WHERE id = $2', [displayName, user.id]);
  }, 204));
  api.post('/api/accounts', signedIn(async (db, user, req) => ({
    id: await createAccount(db, user.id, z.object({ name }).parse(req.body).name),
  }), 201));

  const path = '/api/accounts/:accountId';
  api.get(path, scoped(async (_db, _user, _req, account) => account));
  api.patch(path, scoped(async (db, _user, req, account) => {
    requireAccess(account.permissions.editAccount);
    await db.query('UPDATE accounts SET name = $1 WHERE id = $2', [z.object({ name }).parse(req.body).name, account.id]);
  }, 204));
  api.post(`${path}/activate`, scoped((db, user, _req, account) => setActive(db, user.id, account.id), 204));
  api.get(`${path}/members`, scoped((db, _user, _req, account) => roster(db, account.id, account.permissions)));
  api.patch(`${path}/members/:memberId`, scoped(async (db, user, req, account) => {
    const { role } = z.object({ role: z.enum(roles) }).parse(req.body);
    await changeMembership(db, account.id, user.id, uuid.parse(req.params.memberId), account.permissions, { kind: 'role', role });
  }, 204));
  api.delete(`${path}/members/:memberId`, scoped((db, user, req, account) =>
    changeMembership(db, account.id, user.id, uuid.parse(req.params.memberId), account.permissions, { kind: 'remove' }), 204));
  api.post(`${path}/leave`, scoped((db, user, _req, account) =>
    changeMembership(db, account.id, user.id, user.id, account.permissions, { kind: 'leave' }), 204));
  api.post(`${path}/invitations`, scoped(async (db, user, req, account) => {
    const input = z.object({ email, role: z.enum(roles) }).parse(req.body);
    return invite(db, account.id, user.id, account.permissions, input.email, input.role);
  }, 201));
  api.delete(`${path}/invitations/:invitationId`, scoped((db, _user, req, account) =>
    revoke(db, account.id, uuid.parse(req.params.invitationId), account.permissions), 204));
  // Invitees need not be members yet. The verified token email is the authorization for this transition.
  api.post(`${path}/invitations/:invitationId/accept`, signedIn(async (db, user, req, identity) => {
    await acceptInvitation(db, user.id, identity, uuid.parse(req.params.accountId), uuid.parse(req.params.invitationId));
    return session(db, identity, (await findUser(db, identity.uid))!);
  }));

  api.use((_req, res) => { res.status(404).json({ error: 'Nie znaleziono zasobu.' }); });
  const onError: express.ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof HttpError) res.status(error.status).json({ error: error.message });
    else if (error instanceof z.ZodError || error?.type === 'entity.parse.failed') res.status(400).json({ error: 'Niepoprawne dane żądania.' });
    else if (error?.type === 'entity.too.large') res.status(413).json({ error: 'Żądanie jest za duże.' });
    else {
      console.error('API error', error instanceof Error ? error.name : typeof error, error?.code);
      res.status(500).json({ error: 'Błąd serwera. Spróbuj ponownie.' });
    }
  };
  api.use(onError);
  return api;
}
