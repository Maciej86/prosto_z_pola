import { randomBytes } from 'node:crypto';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { TrackEventInput } from '../../config/schemas.js';
import type { Device } from '../../lib/analytics.js';

interface DayRow extends RowDataPacket { d: string }

// Sól dnia trzymamy WYŁĄCZNIE w pamięci procesu — nie trafia do bazy, binlogu MySQL ani kopii
// zapasowych. Przy zmianie dnia (wg CURDATE() z MySQL — ta sama strefa co raporty) losujemy nową,
// a starą po prostu zapominamy: wczorajszych skrótów nie da się już z niczym powiązać.
// Koszt: restart serwera w trakcie dnia = nowa sól (ta sama osoba policzona dwa razy tego dnia).
// Dzień sprawdzamy co najwyżej raz na 60 s.
const DAY_CHECK_MS = 60_000;
let current: { day: string; salt: string; checkedAt: number } | null = null;

/** Czyści sól z pamięci (dla testów). */
export const resetSaltCache = (): void => {
  current = null;
};

const mysqlToday = async (): Promise<string> => {
  const [[row]] = await pool.query<DayRow[]>(`SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS d`);
  return row.d;
};

/** Zwraca sól na dziś; nowy dzień = nowa, losowa sól (poprzednia znika z pamięci). */
export const get_daily_salt = async (
  now = Date.now(),
  today: () => Promise<string> = mysqlToday,
): Promise<string> => {
  if (current && now - current.checkedAt < DAY_CHECK_MS) return current.salt;
  const day = await today();
  if (!current || current.day !== day) {
    current = { day, salt: randomBytes(32).toString('hex'), checkedAt: now };
  } else {
    current.checkedAt = now;
  }
  return current.salt;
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
