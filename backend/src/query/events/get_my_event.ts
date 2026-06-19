import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Wydarzenie rolnika do formularza edycji (kształt zgodny z EventInput na froncie). */
export interface EventEditData {
  name: string;
  description: string | null;
  photos: string[];
  date: string; // 'YYYY-MM-DD'
  timeFrom: string; // '' gdy brak (EventInput.timeFrom to string)
  timeTo: string; // '' gdy brak
  scheduleMode: 'timed' | 'loose';
  schedule: { time: string; text: string }[];
}

interface DbRow extends RowDataPacket {
  title: string;
  description: string | null;
  coverUrl: string | null;
  date: string;
  timeFrom: string | null;
  timeTo: string | null;
  scheduleMode: 'timed' | 'loose';
  schedule: unknown; // mysql2 auto-parsuje kolumnę JSON; bywa stringiem przy starszych ustawieniach
}

const parseSchedule = (v: unknown): { time: string; text: string }[] => {
  const arr = typeof v === 'string' ? JSON.parse(v) : v;
  return Array.isArray(arr) ? (arr as { time: string; text: string }[]) : [];
};

/** Zwraca dane edycji własnego wydarzenia albo null (brak/cudze). */
export const get_my_event = async (
  organizerId: number,
  eventId: number,
): Promise<EventEditData | null> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT e.title, e.description, e.cover_url AS coverUrl,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS date,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.schedule_mode AS scheduleMode, e.schedule
       FROM events e
      WHERE e.id = :eventId AND e.organizer_id = :me
      LIMIT 1`,
    { eventId, me: organizerId },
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
