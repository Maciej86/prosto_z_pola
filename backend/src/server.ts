import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env, isDev } from './config/env.js';
import { pool } from './db/pool.js';
import { logger } from './lib/logger.js';
import { ok, fail } from './lib/response.js';
import { accessLog } from './middleware/access-log.js';
import { authApi } from './routes/auth_api.js';
import { accountApi } from './routes/account_api.js';
import { offersApi } from './routes/offers_api.js';
import { publicApi } from './routes/public_api.js';
import { uploadsApi } from './routes/uploads_api.js';
import { locationApi } from './routes/location_api.js';
import { reservationsApi } from './routes/reservations_api.js';
import { reviewsApi } from './routes/reviews_api.js';
import { startScheduler } from './jobs/scheduler.js';

const app = express();

// CORS z whitelistą origin + credentials — przeglądarka MUSI móc odsyłać
// ciasteczko refresh (httpOnly), a to wymaga `credentials: true` i konkretnej
// listy origin (z `*` ciasteczka nie przejdą). Lista w env CORS_ORIGINS.
app.use(
  cors({
    origin: env.corsOrigins,
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser()); // parsuje ciasteczka do req.cookies (refresh token)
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

// Routery feature'owe — montowane z prefiksem (wzorzec: routes/<feature>_api.ts).
// UWAGA na kolejność: `offersApi` jest montowany na SZEROKIM `/api` (jego trasy mają
// różne prefiksy: /units, /categories, /offers), a w środku ma router-level
// `requireFarmer`. To middleware odpala się dla KAŻDEJ ścieżki pod `/api` — więc
// gdyby offersApi był przed węższymi routerami, blokowałby np. `/api/location`
// klientowi (403) zanim żądanie do nich dotrze. Dlatego offersApi musi być OSTATNI,
// a wszystkie węższe (auth/account/public/uploads/location) przed nim.
app.use('/api/auth', authApi);
app.use('/api/account', accountApi);
app.use('/api/public', publicApi); // katalog ofert bez logowania
app.use('/api/uploads', uploadsApi);
app.use('/api/location', locationApi);
app.use('/api/reservations', reservationsApi);
app.use('/api/reviews', reviewsApi);
app.use('/api', offersApi); // „łapacz" /units, /categories, /offers — MUSI być ostatni

// Zdjęcia ofert — statycznie, z długim cache (nazwy plików są unikalne/niezmienne).
app.use(
  '/upload',
  express.static(env.uploadDir, { maxAge: '7d', immutable: true, fallthrough: false }),
);

// Minimalny backstop na nieobsłużone błędy — koperta { error, message, data }.
app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Nieobsłużony błąd', { err, path: req.originalUrl });
  res.status(500).json(fail('api.server.error'));
});

app.listen(env.port, () => {
  logger.info(`Backend "Prosto z Pola" wystartował`, { port: env.port, env: env.nodeEnv });
  if (isDev) logger.info(`Health check: http://localhost:${env.port}/health`);
  startScheduler(); // zadania cykliczne (node-cron): auto-domykanie ofert
});
