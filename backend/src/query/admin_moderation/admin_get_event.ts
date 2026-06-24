import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { EventEditData } from '../events/get_my_event.js';

interface DbRow extends RowDataPacket {
  title: string;
  description: string | null;
  coverUrl: string | null;
  date: string;
  timeFrom: string | null;
  timeTo: string | null;
  scheduleMode: 'timed' | 'loose';
  schedule: unknown;
}

const parseSchedule = (v: unknown): { time: string; text: string }[] => {
  const arr = typeof v === 'string' ? JSON.parse(v) : v;
  return Array.isArray(arr) ? (arr as { time: string; text: string }[]) : [];
};

/**
 * Wydarzenie do formularza edycji ADMINA — kształt jak `get_my_event`, BEZ guardu
 * organizatora (admin moderuje cudze). Trasa `GET /api/admin/events/:id` pod requireAdmin.
 */
export const admin_get_event = async (eventId: number): Promise<EventEditData | null> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT e.title, e.description, e.cover_url AS coverUrl,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS date,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.schedule_mode AS scheduleMode, e.schedule
       FROM events e
      WHERE e.id = :eventId
      LIMIT 1`,
    { eventId },
  );
  const r = rows[0];
  if (!r) return null;
  return {
    name: r.title,
    description: r.description,
    photos: r.coverUrl ? [r.coverUrl] : [],
    date: r.date,
    timeFrom: r.timeFrom ?? '',
    timeTo: r.timeTo ?? '',
    scheduleMode: r.scheduleMode,
    schedule: parseSchedule(r.schedule),
  };
};
