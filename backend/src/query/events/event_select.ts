import type { RowDataPacket } from 'mysql2';

/** Wydarzenie zwracane do frontu (kształt 1:1 z modelem Event na froncie). */
export interface EventListItem {
  id: number;
  title: string;
  description: string | null;
  startsAt: string; // 'YYYY-MM-DDTHH:MM:SS' (czas lokalny, bez konwersji TZ)
  endsAt: string | null;
  locationName: string | null;
  organizerId: number;
  organizerName: string;
}

export interface EventDbRow extends RowDataPacket {
  id: number;
  title: string;
  description: string | null;
  eventDate: string; // 'YYYY-MM-DD'
  timeFrom: string | null; // 'HH:MM'
  timeTo: string | null; // 'HH:MM'
  organizerId: number;
  organizerName: string;
}

/** Składa startsAt/endsAt z daty + godzin (TZ-bezpiecznie, bez Date.toISOString). */
export const mapEventRow = (r: EventDbRow): EventListItem => ({
  id: r.id,
  title: r.title,
  description: r.description,
  startsAt: `${r.eventDate}T${r.timeFrom ?? '00:00'}:00`,
  endsAt: r.timeTo ? `${r.eventDate}T${r.timeTo}:00` : null,
  locationName: null,
  organizerId: r.organizerId,
  organizerName: r.organizerName,
});
