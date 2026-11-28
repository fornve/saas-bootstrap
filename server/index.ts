import { app } from './app.js';
import { firebaseAuth } from './auth.js';
import { database } from './db.js';

const pool = database();
const { verify } = firebaseAuth();
const port = Number(process.env.PORT ?? '3000');
const server = app(pool, verify).listen(port, '0.0.0.0', () => console.log(`API listening on ${port}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => { void pool.end(); }));
}
