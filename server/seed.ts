import { firebaseAuth } from './infrastructure/auth/firebase.js';
import { database, transaction } from './infrastructure/database/connection.js';
import { bootstrap } from './modules/session/service.js';

if (process.env.NODE_ENV === 'production' || !process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIREBASE_PROJECT_ID?.startsWith('demo-')) {
  throw new Error('The seed is for local demo Firebase projects only');
}
const { auth } = firebaseAuth();
const pool = database();
const demo = { uid: 'saas-bootstrap-demo', email: 'demo@example.test', emailVerified: true, displayName: 'Demo' };
const teammate = { uid: 'saas-bootstrap-teammate', email: 'teammate@example.test', emailVerified: true, displayName: 'Demo team' };
try {
  for (const user of [demo, teammate]) {
    await auth.createUser({ ...user, password: 'local-demo-only!' }).catch(error => {
      if (error.code !== 'auth/uid-already-exists') throw error;
    });
  }
  await transaction(pool, async db => {
    const a = await bootstrap(db, { ...demo, name: demo.displayName });
    const b = await bootstrap(db, { ...teammate, name: teammate.displayName });
    const own = a.accounts.find(account => account.role === 'owner');
    const team = b.accounts.find(account => account.role === 'owner');
    if (!own || !team) return;
    await db.query("UPDATE accounts SET name = 'Demo account' WHERE id = $1 AND name = 'My account'", [own.id]);
    await db.query("UPDATE accounts SET name = 'Demo team' WHERE id = $1 AND name = 'My account'", [team.id]);
    await db.query("INSERT INTO memberships (account_id, user_id, role) VALUES ($1, $2, 'viewer') ON CONFLICT DO NOTHING", [team.id, a.user.id]);
  });
  console.log('Demo accounts are ready: demo@example.test / local-demo-only!');
} finally {
  await pool.end();
}
