import express from 'express';
import cors from 'cors';
import { env, isDev } from './config/env.js';
import { pool } from './db/pool.js';

const app = express();

app.use(cors());
app.use(express.json());

/** Health check — potwierdza, że serwer i baza żyją. */
app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'up', env: env.nodeEnv });
  } catch {
    res.status(503).json({ status: 'error', db: 'down' });
  }
});

app.listen(env.port, () => {
  console.log(`🌱 Backend "Prosto z Pola" działa na http://localhost:${env.port}`);
  if (isDev) console.log(`   Health check: http://localhost:${env.port}/health`);
});
