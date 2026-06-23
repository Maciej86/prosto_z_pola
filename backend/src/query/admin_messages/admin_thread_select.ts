import type { RowDataPacket } from 'mysql2';
import { collectMentionIds, type OfferMention } from '../messages/conversation_select.js';

export interface AdminMessageDbRow extends RowDataPacket {
  id: number;
  fromAdmin: number;
  senderAdminId: number | null;
  senderAdminName: string | null;
  body: string;
  createdAt: string | Date;
}

export interface AdminThreadMessage {
  id: number;
  fromAdmin: boolean;
  senderAdminName: string | null; // tylko strona admina; user zawsze null
  body: string;
  createdAt: string;
  mentions: OfferMention[]; // oferty wspomniane w body (token [[offer:ID]]) — do linków
}

/**
 * Maper wierszy wiadomości wątku administracji. `includeSenderName=false` → ukrywa nick admina
 * (prywatność po stronie użytkownika). `titles` = mapa id→tytuł ofert do rozwiązania wzmianek.
 */
export const mapAdminMessageRows = (
  rows: AdminMessageDbRow[],
  includeSenderName: boolean,
  titles: Map<number, string>,
): AdminThreadMessage[] =>
  rows.map((r) => ({
    id: r.id,
    fromAdmin: r.fromAdmin === 1,
    senderAdminName: includeSenderName ? r.senderAdminName : null,
    body: r.body,
    createdAt: new Date(r.createdAt).toISOString(),
    mentions: collectMentionIds([r.body]).map((id) => ({ id, title: titles.get(id) ?? null })),
  }));
