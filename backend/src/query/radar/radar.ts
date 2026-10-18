import { createHash } from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { RadarSourceInput } from '../../config/schemas.js';

export type RadarItemStatus = 'new' | 'relevant' | 'dismissed' | 'used';

export interface RadarSource {
  id: number;
  name: string;
  url: string;
  kind: 'rss' | 'page';
  enabled: boolean;
  lastFetchedAt: string | null;
  lastStatus: 'ok' | 'error' | 'blocked' | null;
  lastError: string | null;
  lastFound: number | null;
}

export interface RadarItem {
  id: number;
  sourceId: number;
  sourceName: string;
  title: string;
  url: string | null;
  eventDate: string | null;
  place: string | null;
  summary: string | null;
  status: RadarItemStatus;
  createdAt: string;
}

export interface NewRadarItem {
  title: string;
  url: string | null;
  eventDate: string | null;
  place: string | null;
  summary: string | null;
}

interface SourceRow extends RowDataPacket {
  id: number; name: string; url: string; kind: 'rss' | 'page'; enabled: number;
  last_fetched_at: Date | null; last_status: RadarSource['lastStatus']; last_error: string | null; last_found: number | null;
}
interface ItemRow extends RowDataPacket {
  id: number; source_id: number; source_name: string; title: string; url: string | null; event_date: string | null;
  place: string | null; summary: string | null; status: RadarItemStatus; created_at: Date;
}

const toSource = (r: SourceRow): RadarSource => ({
  id: r.id,
  name: r.name,
  url: r.url,
  kind: r.kind,
  enabled: r.enabled === 1,
  lastFetchedAt: r.last_fetched_at ? new Date(r.last_fetched_at).toISOString() : null,
  lastStatus: r.last_status,
  lastError: r.last_error,
  lastFound: r.last_found,
});

export const list_radar_sources = async (onlyEnabled = false): Promise<RadarSource[]> => {
  const [rows] = await pool.query<SourceRow[]>(
    `SELECT * FROM radar_sources ${onlyEnabled ? 'WHERE enabled = 1' : ''} ORDER BY name`,
  );
  return rows.map(toSource);
};

export const get_radar_source = async (id: number): Promise<RadarSource | null> => {
  const [rows] = await pool.query<SourceRow[]>('SELECT * FROM radar_sources WHERE id = :id', { id });
  return rows[0] ? toSource(rows[0]) : null;
};

export const create_radar_source = async (input: RadarSourceInput): Promise<number> => {
  const [res] = await pool.execute<ResultSetHeader>(
    'INSERT INTO radar_sources (name, url, kind, enabled) VALUES (:name, :url, :kind, :enabled)',
    { name: input.name, url: input.url, kind: input.kind, enabled: input.enabled === false ? 0 : 1 },
  );
  return res.insertId;
};

export const update_radar_source = async (id: number, input: RadarSourceInput): Promise<boolean> => {
  const [res] = await pool.execute<ResultSetHeader>(
    'UPDATE radar_sources SET name = :name, url = :url, kind = :kind, enabled = :enabled WHERE id = :id',
    { id, name: input.name, url: input.url, kind: input.kind, enabled: input.enabled === false ? 0 : 1 },
  );
  return res.affectedRows > 0;
};

export const delete_radar_source = async (id: number): Promise<boolean> => {
  const [res] = await pool.execute<ResultSetHeader>('DELETE FROM radar_sources WHERE id = :id', { id });
  return res.affectedRows > 0;
};

export const record_source_fetch = async (
  id: number,
  result: { status: 'ok' | 'error' | 'blocked'; error?: string | null; found?: number },
): Promise<void> => {
  await pool.execute(
    `UPDATE radar_sources SET last_fetched_at = NOW(), last_status = :status, last_error = :error, last_found = :found
     WHERE id = :id`,
    { id, status: result.status, error: result.error ? result.error.slice(0, 255) : null, found: result.found ?? null },
  );
};

/** Klucz deduplikacji — to samo wydarzenie z tego samego źródła nie wpadnie drugi raz. */
export const radarDedupeHash = (sourceId: number, item: NewRadarItem): string =>
  createHash('sha256')
    .update(`${sourceId}|${item.url ?? ''}|${item.title.trim().toLowerCase()}|${item.eventDate ?? ''}`)
    .digest('hex');

/** Dodaje nowe pozycje (duplikaty pomija). Zwraca liczbę faktycznie dodanych. */
export const insert_radar_items = async (sourceId: number, items: NewRadarItem[]): Promise<number> => {
  let added = 0;
  for (const item of items) {
    const [res] = await pool.execute<ResultSetHeader>(
      `INSERT IGNORE INTO radar_items (source_id, title, url, event_date, place, summary, dedupe_hash)
       VALUES (:sourceId, :title, :url, :date, :place, :summary, :hash)`,
      {
        sourceId,
        title: item.title.slice(0, 255),
        url: item.url ? item.url.slice(0, 500) : null,
        date: item.eventDate,
        place: item.place ? item.place.slice(0, 160) : null,
        summary: item.summary ? item.summary.slice(0, 500) : null,
        hash: radarDedupeHash(sourceId, item),
      },
    );
    added += res.affectedRows;
  }
  return added;
};

/**
 * Pozycje radaru wg statusu. Dla „nowe” i „istotne” chowamy wydarzenia, które już minęły
 * (z datą wcześniejszą niż dziś) — na ich podstawie nic już nie zrobimy.
 */
export const list_radar_items = async (status: RadarItemStatus): Promise<RadarItem[]> => {
  const hidePast = status === 'new' || status === 'relevant';
  const [rows] = await pool.query<ItemRow[]>(
    `SELECT i.id, i.source_id, s.name AS source_name, i.title, i.url,
            DATE_FORMAT(i.event_date, '%Y-%m-%d') AS event_date, i.place, i.summary, i.status, i.created_at
     FROM radar_items i JOIN radar_sources s ON s.id = i.source_id
     WHERE i.status = :status ${hidePast ? 'AND (i.event_date IS NULL OR i.event_date >= CURDATE())' : ''}
     ORDER BY i.event_date IS NULL, i.event_date, i.created_at DESC
     LIMIT 200`,
    { status },
  );
  return rows.map((r) => ({
    id: r.id,
    sourceId: r.source_id,
    sourceName: r.source_name,
    title: r.title,
    url: r.url,
    eventDate: r.event_date,
    place: r.place,
    summary: r.summary,
    status: r.status,
    createdAt: new Date(r.created_at).toISOString(),
  }));
};

export const get_radar_item = async (id: number): Promise<RadarItem | null> => {
  const [rows] = await pool.query<ItemRow[]>(
    `SELECT i.id, i.source_id, s.name AS source_name, i.title, i.url,
            DATE_FORMAT(i.event_date, '%Y-%m-%d') AS event_date, i.place, i.summary, i.status, i.created_at
     FROM radar_items i JOIN radar_sources s ON s.id = i.source_id WHERE i.id = :id`,
    { id },
  );
  const r = rows[0];
  return r
    ? {
        id: r.id, sourceId: r.source_id, sourceName: r.source_name, title: r.title, url: r.url, eventDate: r.event_date,
        place: r.place, summary: r.summary, status: r.status, createdAt: new Date(r.created_at).toISOString(),
      }
    : null;
};

export const set_radar_item_status = async (id: number, status: RadarItemStatus): Promise<boolean> => {
  const [res] = await pool.execute<ResultSetHeader>('UPDATE radar_items SET status = :status WHERE id = :id', { id, status });
  return res.affectedRows > 0;
};

export interface OwnEvent {
  id: number;
  title: string;
  eventDate: string;
  organizer: string;
}

interface OwnEventRow extends RowDataPacket { id: number; title: string; event_date: string; organizer: string }

/** Nasze nadchodzące wydarzenia (z aplikacji) — też paliwo na posty. */
export const list_own_upcoming_events = async (): Promise<OwnEvent[]> => {
  const [rows] = await pool.query<OwnEventRow[]>(
    `SELECT e.id, e.title, DATE_FORMAT(e.event_date, '%Y-%m-%d') AS event_date,
            COALESCE(u.farm_name, u.display_name) AS organizer
     FROM events e JOIN users u ON u.id = e.organizer_id
     WHERE e.event_date >= CURDATE() AND e.hidden_at IS NULL AND e.moderated_by IS NULL
     ORDER BY e.event_date LIMIT 30`,
  );
  return rows.map((r) => ({ id: r.id, title: r.title, eventDate: r.event_date, organizer: r.organizer }));
};
