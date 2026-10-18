import { randomBytes } from 'node:crypto';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { TrackEventInput } from '../../config/schemas.js';
import type { Device } from '../../lib/analytics.js';

interface SaltRow extends RowDataPacket { salt: string }

// Sól dnia trzymamy chwilę w pamięci, żeby nie pytać bazy przy każdym zdarzeniu.
// 60 s TTL: po północy przez najwyżej minutę może jeszcze zadziałać wczorajsza sól — bez znaczenia.
const SALT_TTL_MS = 60_000;
let cached: { salt: string; until: number } | null = null;

/** Czyści pamięć podręczną soli (dla testów). */
export const resetSaltCache = (): void => {
  cached = null;
};

/**
 * Zwraca sól na DZIŚ (wg `CURDATE()` z MySQL — ta sama strefa co raporty). Jeśli jeszcze jej
 * nie ma, tworzy losową. `INSERT IGNORE` sprawia, że przy wyścigu dwóch żądań o północy
 * wygra jedna sól, a obie odczytają tę samą.
 */
export const get_daily_salt = async (now = Date.now()): Promise<string> => {
  if (cached && cached.until > now) return cached.salt;
  await pool.execute('INSERT IGNORE INTO analytics_salts (day, salt) VALUES (CURDATE(), ?)', [
    randomBytes(32).toString('hex'),
  ]);
  const [rows] = await pool.query<SaltRow[]>('SELECT salt FROM analytics_salts WHERE day = CURDATE()');
  const salt = rows[0].salt;
  cached = { salt, until: now + SALT_TTL_MS };
  return salt;
};

export interface RecordEventRow {
  input: TrackEventInput;
  referrerHost: string | null;
  device: Device;
  visitorHash: string;
}

/** Zapisuje jedno zdarzenie (już zwalidowane i zanonimizowane w trasie). */
export const record_event = async ({ input, referrerHost, device, visitorHash }: RecordEventRow): Promise<void> => {
  const props = input.props && Object.keys(input.props).length > 0 ? JSON.stringify(input.props) : null;
  await pool.execute(
    `INSERT INTO analytics_events
       (event, path, props, utm_source, utm_medium, utm_campaign, referrer_host, device, visitor_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.event,
      input.path,
      props,
      input.utmSource ?? null,
      input.utmMedium ?? null,
      input.utmCampaign ?? null,
      referrerHost,
      device,
      visitorHash,
    ],
  );
};
