import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { get_attendance_summary } from './event_attendance.js';

/** Publiczne szczegóły wydarzenia + lokalizacja organizatora (JOIN users). */
export interface PublicEventDetail {
  id: number;
  title: string;
  description: string | null;
  coverUrl: string | null;
  date: string; // 'YYYY-MM-DD'
  timeFrom: string | null; // 'HH:MM'
  timeTo: string | null; // 'HH:MM'
  scheduleMode: 'timed' | 'loose';
  schedule: { time: string; text: string }[];
  organizerId: number;
  organizerName: string;
  lat: number | null;
  lng: number | null;
  address: string | null;
  directions: string | null;
  attendeeCount: number;
  attendeesPreview: { displayName: string | null; avatarUrl: string | null }[];
  youAttend: boolean;
}

interface DbRow extends RowDataPacket {
  id: number;
  title: string;
  description: string | null;
  coverUrl: string | null;
  date: string;
  timeFrom: string | null;
  timeTo: string | null;
  scheduleMode: 'timed' | 'loose';
  schedule: unknown; // mysql2 auto-parsuje JSON; fallback na string
  organizerId: number;
  organizerName: string;
  lat: string | null;
  lng: string | null;
  address: string | null;
  directions: string | null;
}

const num = (v: string | null): number | null => (v === null ? null : Number(v));
const parseSchedule = (v: unknown): { time: string; text: string }[] => {
  try {
    const arr = typeof v === 'string' ? JSON.parse(v) : v;
    return Array.isArray(arr) ? (arr as { time: string; text: string }[]) : [];
  } catch {
    return [];
  }
};

/** Widoczne (nie ukryte) wydarzenie wg id; null gdy brak/ukryte. */
export const get_public_event = async (
  id: number,
  userId: number | null = null,
  token: string | null = null,
): Promise<PublicEventDetail | null> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT e.id, e.title, e.description, e.cover_url AS coverUrl,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS date,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.schedule_mode AS scheduleMode, e.schedule,
            e.organizer_id AS organizerId,
            COALESCE(NULLIF(u.farm_name, ''), u.display_name) AS organizerName,
            u.loc_lat AS lat, u.loc_lng AS lng, u.loc_address AS address, u.loc_directions AS directions
       FROM events e
       JOIN users u ON u.id = e.organizer_id
      WHERE e.id = :id AND e.hidden_at IS NULL AND u.blocked_at IS NULL
      LIMIT 1`,
    { id },
  );
  const r = rows[0];
  if (!r) return null;
  const attendance = await get_attendance_summary(id, userId, token);
  return {
    id: r.id, title: r.title, description: r.description, coverUrl: r.coverUrl,
    date: r.date, timeFrom: r.timeFrom, timeTo: r.timeTo,
    scheduleMode: r.scheduleMode, schedule: parseSchedule(r.schedule),
    organizerId: r.organizerId, organizerName: r.organizerName,
    lat: num(r.lat), lng: num(r.lng), address: r.address, directions: r.directions,
    ...attendance,
  };
};
