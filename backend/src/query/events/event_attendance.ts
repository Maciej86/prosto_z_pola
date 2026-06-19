import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface AttendeePreview {
  displayName: string | null; // null = uczestnik anonimowy (front → emoji)
  avatarUrl: string | null;
}

export interface AttendanceSummary {
  attendeeCount: number;
  attendeesPreview: AttendeePreview[]; // do 5, najnowsi pierwsi
  youAttend: boolean;
}

interface CountRow extends RowDataPacket { c: number }
interface PreviewRow extends RowDataPacket { displayName: string | null; avatarUrl: string | null }
interface MineRow extends RowDataPacket { c: number }

/** Czysty mapper wiersza podglądu (zalogowany → dane, anonim → null-e). */
export const mapPreviewRow = (r: { displayName: string | null; avatarUrl: string | null }): AttendeePreview => ({
  displayName: r.displayName,
  avatarUrl: r.avatarUrl,
});

/**
 * Liczba uczestników + ostatnich 5 (najnowsi) + czy bieżący odbiorca już dołączył.
 * youAttend liczone po user_id (zalogowany) ALBO po anon_token (anonim z ?token=).
 */
export const get_attendance_summary = async (
  eventId: number,
  userId: number | null,
  token: string | null,
): Promise<AttendanceSummary> => {
  const [countRows] = await pool.execute<CountRow[]>(
    `SELECT COUNT(*) AS c FROM event_attendees WHERE event_id = :eventId`,
    { eventId },
  );
  const [previewRows] = await pool.execute<PreviewRow[]>(
    `SELECT u.display_name AS displayName, u.avatar_url AS avatarUrl
       FROM event_attendees a
       LEFT JOIN users u ON u.id = a.user_id
      WHERE a.event_id = :eventId
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT 5`,
    { eventId },
  );

  let youAttend = false;
  if (userId != null && userId > 0) {
    const [mine] = await pool.execute<MineRow[]>(
      `SELECT COUNT(*) AS c FROM event_attendees WHERE event_id = :eventId AND user_id = :userId`,
      { eventId, userId },
    );
    youAttend = Number(mine[0]?.c ?? 0) > 0;
  } else if (token) {
    const [mine] = await pool.execute<MineRow[]>(
      `SELECT COUNT(*) AS c FROM event_attendees WHERE event_id = :eventId AND anon_token = :token`,
      { eventId, token },
    );
    youAttend = Number(mine[0]?.c ?? 0) > 0;
  }

  return {
    attendeeCount: Number(countRows[0]?.c ?? 0),
    attendeesPreview: previewRows.map(mapPreviewRow),
    youAttend,
  };
};
