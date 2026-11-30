import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { app } from '../server/app.js';
import type { Identity } from '../server/infrastructure/auth/firebase.js';
import { database } from '../server/infrastructure/database/connection.js';
import { migrate } from '../server/migrations.js';
import type { Bootstrap, Role, Roster, Session } from '../shared/contracts.js';

const pool = database();
const identities = new Map<string, Identity>();
const api = request(app(pool, async token => {
  const identity = identities.get(token);
  if (!identity) throw new Error('Unknown test token');
  return identity;
}));

before(() => migrate(pool));
after(() => pool.end());

function identity(email = `${randomUUID()}@example.test`, emailVerified = true) {
  const uid = randomUUID();
  identities.set(uid, { uid, name: 'Test user', email, emailVerified });
  return uid;
}
async function login(token: string): Promise<Bootstrap> {
  return (await api.post('/api/session').auth(token, { type: 'bearer' }).expect(200)).body;
}
async function me(token: string): Promise<Session> {
  return (await api.get('/api/me').auth(token, { type: 'bearer' }).expect(200)).body;
}

test('every protected route rejects missing and invalid tokens', async () => {
  const account = `/api/accounts/${randomUUID()}`;
  const member = `${account}/members/${randomUUID()}`;
  const invitation = `${account}/invitations/${randomUUID()}`;
  const routes = [
    ['post', '/api/session'], ['get', '/api/me'], ['patch', '/api/me'], ['post', '/api/accounts'],
    ['get', account], ['patch', account], ['post', `${account}/activate`], ['get', `${account}/members`],
    ['patch', member], ['delete', member], ['post', `${account}/leave`],
    ['post', `${account}/invitations`], ['delete', invitation], ['post', `${invitation}/accept`],
  ] as const;
  for (const [method, path] of routes) {
    await api[method](path).expect(401);
    await api[method](path).auth('invalid-token', { type: 'bearer' }).expect(401);
  }
  await api.get('/api/ready').expect(200, { ready: true });
});

test('profile updates and account creation, rename and activation retain their HTTP contracts', async () => {
  const a = await owner();
  await api.patch('/api/me').auth(a.token, { type: 'bearer' }).send({ displayName: 'Updated name' }).expect(204);
  assert.equal((await me(a.token)).user.displayName, 'Updated name');
  const created = await api.post('/api/accounts').auth(a.token, { type: 'bearer' }).send({ name: 'New account' }).expect(201);
  const path = accountPath(created.body.id);
  await api.patch(path).auth(a.token, { type: 'bearer' }).send({ name: 'Renamed' }).expect(204);
  const account = (await api.get(path).auth(a.token, { type: 'bearer' }).expect(200)).body;
  assert.equal(account.name, 'Renamed');
  assert.equal(account.role, 'owner');
  await api.post(`${accountPath(a.accountId)}/activate`).auth(a.token, { type: 'bearer' }).expect(204);
  assert.equal((await me(a.token)).activeAccountId, a.accountId);
});

test('viewer can read members but cannot manage the account, membership or invitations', async () => {
  const a = await owner();
  const email = freshEmail();
  await invite(a.token, a.accountId, email, 'viewer');
  const token = identity(email);
  const viewer = await login(token);
  const pending = await invite(a.token, a.accountId, freshEmail(), 'editor');
  const path = accountPath(a.accountId);
  const members = await roster(token, a.accountId);
  assert.equal(members.members.length, 2);
  assert.deepEqual(members.invitations, []);
  await api.patch(path).auth(token, { type: 'bearer' }).send({ name: 'Forbidden' }).expect(403);
  await role(token, a.accountId, viewer.user.id, 'owner').expect(403);
  await api.delete(`${path}/members/${a.userId}`).auth(token, { type: 'bearer' }).expect(403);
  await api.post(`${path}/invitations`).auth(token, { type: 'bearer' }).send({ email: freshEmail(), role: 'viewer' }).expect(403);
  await api.delete(`${path}/invitations/${pending}`).auth(token, { type: 'bearer' }).expect(403);
  await api.post(`${path}/leave`).auth(token, { type: 'bearer' }).expect(204);
  await api.get(path).auth(token, { type: 'bearer' }).expect(403);
});

test('concurrent and repeated first sign-in returns the same user and exactly one owned account', async () => {
  const token = identity();
  const sessions = await Promise.all(Array.from({ length: 12 }, () => login(token)));
  sessions.push(await login(token));
  const userId = sessions[0].user.id;
  const accountId = sessions[0].activeAccountId;
  assert.ok(accountId);
  for (const session of sessions) {
    assert.equal(session.user.id, userId);
    assert.equal(session.activeAccountId, accountId);
    assert.deepEqual(session.accounts.map(({ id, role }) => [id, role]), [[accountId, 'owner']]);
  }
  assert.equal((await me(token)).accounts.length, 1);
});

function accountPath(id: string) { return `/api/accounts/${id}`; }
async function owner() {
  const token = identity();
  const session = await login(token);
  return { token, accountId: session.accounts[0].id, userId: session.user.id };
}
async function invite(token: string, accountId: string, email: string, role: Role) {
  const response = await api.post(`${accountPath(accountId)}/invitations`).auth(token, { type: 'bearer' }).send({ email, role }).expect(201);
  return String(response.body.id);
}
function accept(token: string, accountId: string, id: string) {
  return api.post(`${accountPath(accountId)}/invitations/${id}/accept`).auth(token, { type: 'bearer' });
}
function role(token: string, accountId: string, userId: string, role: Role) {
  return api.patch(`${accountPath(accountId)}/members/${userId}`).auth(token, { type: 'bearer' }).send({ role });
}
async function roster(token: string, accountId: string): Promise<Roster> {
  return (await api.get(`${accountPath(accountId)}/members`).auth(token, { type: 'bearer' }).expect(200)).body;
}
function freshEmail() { return `${randomUUID()}@example.test`; }

test('nonmembers cannot read or change another account', async () => {
  const a = await owner();
  const b = await owner();
  const path = accountPath(a.accountId);
  await api.get(path).expect(401);
  await api.get(path).auth(b.token, { type: 'bearer' }).expect(403);
  await api.get(`${path}/members`).auth(b.token, { type: 'bearer' }).expect(403);
  await api.patch(path).auth(b.token, { type: 'bearer' }).send({ name: 'Unexpected rename' }).expect(403);
  await role(b.token, a.accountId, a.userId, 'viewer').expect(403);
  // Being an owner elsewhere does not authorize touching a member ID from this account.
  await role(b.token, b.accountId, a.userId, 'viewer').expect(404);
  assert.equal((await roster(a.token, a.accountId)).members[0].role, 'owner');
});

test('only the matching verified email from the token can accept, even if the body claims otherwise', async () => {
  const a = await owner();
  const email = freshEmail();
  const id = await invite(a.token, a.accountId, `  ${email.toUpperCase()}  `, 'editor');
  const wrong = identity();
  const unverified = identity(email, false);
  for (const token of [wrong, unverified]) {
    const session = await login(token);
    assert.deepEqual(session.invitations, []);
    assert.equal(session.accounts.length, 1);
    await accept(token, a.accountId, id).send({ email, email_verified: true }).expect(403);
  }
  const b = identity(email);
  const first = await login(b);
  assert.equal(first.activeAccountId, a.accountId);
  assert.equal(first.accounts.find(account => account.id === a.accountId)?.role, 'editor');
  assert.ok(first.accounts.some(account => account.id !== a.accountId && account.role === 'owner'));
  assert.equal(first.accounts.length, 2);
  assert.deepEqual((await roster(a.token, a.accountId)).invitations, []);
  assert.equal((await login(b)).activeAccountId, a.accountId);
});

test('parallel acceptance and retries preserve an existing role and do not duplicate membership', async () => {
  const a = await owner();
  const email = freshEmail();
  const b = identity(email);
  const session = await login(b);
  const initial = await invite(a.token, a.accountId, email, 'editor');
  await accept(b, a.accountId, initial).expect(200);
  const later = await invite(a.token, a.accountId, email, 'viewer');
  await Promise.all(Array.from({ length: 8 }, () => accept(b, a.accountId, later).expect(200)));
  for (const id of [initial, later]) await accept(b, a.accountId, id).expect(200);
  const members = (await roster(a.token, a.accountId)).members.filter(member => member.id === session.user.id);
  assert.deepEqual(members.map(member => member.role), ['editor']);
});

test('team_manager cannot promote anyone to owner, but can switch editor and viewer', async () => {
  const a = await owner();
  const managerEmail = freshEmail();
  const memberEmail = freshEmail();
  await invite(a.token, a.accountId, managerEmail, 'team_manager');
  await invite(a.token, a.accountId, memberEmail, 'editor');
  const manager = identity(managerEmail);
  const managerSession = await login(manager);
  const member = await login(identity(memberEmail));
  await role(manager, a.accountId, managerSession.user.id, 'owner').expect(403);
  await role(manager, a.accountId, member.user.id, 'owner').expect(403);
  await role(manager, a.accountId, a.userId, 'viewer').expect(403);
  await api.post(`${accountPath(a.accountId)}/invitations`).auth(manager, { type: 'bearer' }).send({ email: freshEmail(), role: 'owner' }).expect(403);
  await role(manager, a.accountId, member.user.id, 'viewer').expect(204);
  assert.equal((await roster(a.token, a.accountId)).members.find(row => row.id === member.user.id)?.role, 'viewer');
});

test('only one of the final two owners can leave concurrently', async () => {
  const a = await owner();
  const email = freshEmail();
  await invite(a.token, a.accountId, email, 'editor');
  const token = identity(email);
  const b = await login(token);
  await role(a.token, a.accountId, b.user.id, 'owner').expect(204);
  const tokens = [a.token, token];
  const results = await Promise.all(tokens.map(token => api.post(`${accountPath(a.accountId)}/leave`).auth(token, { type: 'bearer' })));
  assert.deepEqual(results.map(result => result.status).sort(), [204, 409]);
  const winner = tokens[results.findIndex(result => result.status === 409)];
  const departed = tokens[results.findIndex(result => result.status === 204)];
  assert.deepEqual((await roster(winner, a.accountId)).members.map(row => row.role), ['owner']);
  assert.notEqual((await login(departed)).activeAccountId, a.accountId);
  const remaining = (await roster(winner, a.accountId)).members[0].id;
  await role(winner, a.accountId, remaining, 'editor').expect(409, {
    code: 'lastOwner', error: 'The account must have at least one owner.',
  });
  await api.delete(`${accountPath(a.accountId)}/members/${remaining}`).auth(winner, { type: 'bearer' }).expect(409);
});

test('multiple invitations stay pending until chosen; revocation prevents acceptance', async () => {
  const a = await owner();
  const b = await owner();
  const c = await owner();
  const email = freshEmail();
  const first = await invite(a.token, a.accountId, email, 'editor');
  const second = await invite(b.token, b.accountId, email, 'viewer');
  const third = await invite(c.token, c.accountId, email, 'editor');
  const token = identity(email);
  const session = await login(token);
  assert.equal(session.chooseInvitation, true);
  assert.equal(session.accounts.length, 1);
  assert.deepEqual(new Set(session.invitations.map(inv => inv.accountId)), new Set([a.accountId, b.accountId, c.accountId]));
  await accept(token, b.accountId, first).expect(403);
  const joined: Session = (await accept(token, a.accountId, first).expect(200)).body;
  assert.equal(joined.activeAccountId, a.accountId);
  assert.deepEqual(new Set(joined.invitations.map(inv => inv.id)), new Set([second, third]));
  assert.equal((await login(token)).chooseInvitation, false);
  await api.delete(`${accountPath(b.accountId)}/invitations/${second}`).auth(b.token, { type: 'bearer' }).expect(204);
  await accept(token, b.accountId, second).expect(409);
  assert.deepEqual((await me(token)).invitations.map(inv => inv.id), [third]);
  await accept(token, c.accountId, third).expect(200);
  assert.deepEqual((await me(token)).invitations, []);
});
