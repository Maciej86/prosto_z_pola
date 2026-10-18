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
import { messagesApi } from './routes/messages_api.js';
import { eventsApi } from './routes/events_api.js';
import { adminApi } from './routes/admin_api.js';
import { reportsApi } from './routes/reports_api.js';
import { announcementsApi } from './routes/announcements_api.js';
import { analyticsApi } from './routes/analytics_api.js';
import { adminAiApi } from './routes/admin_ai_api.js';
import { adminMarketingApi } from './routes/admin_marketing_api.js';
import { startScheduler } from './jobs/scheduler.js';

const app = express();
// Za reverse proxy (nginx) — IP klienta z X-Forwarded-For (analityka, audit log). Patrz env.trustProxy.
if (env.trustProxy) app.set('trust proxy', 1);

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
// `offersApi` jest na szerokim `/api` (jego trasy mają różne prefiksy: /units,
// /categories, /offers) i strażnik `requireFarmer` wisi w nim PER-TRASA, więc nie
// blokuje innych ścieżek pod `/api`. Kolejność montowania nie jest już pułapką;
// offersApi trzymamy ostatni czysto porządkowo (najszerszy prefiks na końcu).
app.use('/api/auth', authApi);
app.use('/api/account', accountApi);
app.use('/api/public', publicApi); // katalog ofert bez logowania
app.use('/api/uploads', uploadsApi);
app.use('/api/location', locationApi);
app.use('/api/reservations', reservationsApi);
app.use('/api/reviews', reviewsApi);
app.use('/api/messages', messagesApi);
app.use('/api/events', eventsApi);
app.use('/api/admin/ai', adminAiApi); // Modele AI (dostawcy, kolejność, test)
app.use('/api/admin/marketing', adminMarketingApi); // Studio treści, grupy, asystent, radar
app.use('/api/admin', adminApi);
app.use('/api/reports', reportsApi);
app.use('/api/announcements', announcementsApi);
app.use('/api/analytics', analyticsApi); // zdarzenia z track() — publiczne, bez ciasteczek
app.use('/api', offersApi); // /units, /categories, /offers (każda trasa: requireAuth+requireFarmer)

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
