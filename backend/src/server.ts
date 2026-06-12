import express from 'express';
import cors from 'cors';
import { env, isDev } from './config/env.js';
import { pool } from './db/pool.js';
import { logger } from './lib/logger.js';
import { ok, fail } from './lib/response.js';
import { accessLog } from './middleware/access-log.js';
import { errorHandler } from './middleware/error.js';
import { authRoutes } from './modules/auth/auth.routes.js';

const app = express();

app.use(cors());
app.use(express.json());
app.use(accessLog); // log dostępu HTTP (folder access/)

/** Health check — potwierdza, że serwer i baza żyją. */
app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json(ok('api.health.ok', { db: 'up', env: env.nodeEnv }));
  } catch {
    res.status(503).json(fail('api.health.dbDown', { db: 'down' }));
  }
});

app.use('/api/auth', authRoutes);

// Centralny handler błędów — ZAWSZE jako ostatni.
app.use(errorHandler);

app.listen(env.port, () => {
  logger.info(`Backend "Prosto z Pola" wystartował`, { port: env.port, env: env.nodeEnv });
  if (isDev) logger.info(`Health check: http://localhost:${env.port}/health`);
});
