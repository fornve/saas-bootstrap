import { database } from './db.js';
import { migrate } from './migrations.js';

const pool = database();
try { await migrate(pool); } finally { await pool.end(); }
