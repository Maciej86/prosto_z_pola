import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Pojedyncza wzmianka oferty rozwiązana z tokenu [[offer:ID]] (title=null gdy oferta zniknęła). */
export interface OfferMention {
  id: number;
  title: string | null;
}

/** Wiadomość zwracana do frontu. `mentions` = oferty wspomniane w `body`. `senderId` = null → nadawca usunął konto (tombstone). */
export interface MessageRow {
  id: number;
  conversationId: number;
  senderId: number | null;
  body: string;
  createdAt: string;
  mentions: OfferMention[];
}

/** Podsumowanie czatu na liście (druga strona + podgląd + licznik nieprzeczytanych). Pola `other*` = null, gdy druga strona usunęła konto. */
export interface ConversationSummary {
  id: number;
  otherId: number | null;
  otherDisplayName: string | null;
  otherFarmName: string | null;
  otherAvatarUrl: string | null;
  otherRole: 'farmer' | 'customer' | 'admin' | null;
  lastBody: string | null;
  lastSenderId: number | null;
  lastMessageAt: string | null;
  unreadCount: number;
  kind: 'peer' | 'admin';
}

export interface MessageDbRow extends RowDataPacket {
  id: number;
  conversationId: number;
  senderId: number | null;
  body: string;
  createdAt: string | Date;
}

const MENTION_RE = /\[\[offer:(\d+)\]\]/g;

/** Wyciąga unikalne ID ofert wspomnianych w treściach (token [[offer:ID]]). */
export const collectMentionIds = (bodies: string[]): number[] => {
  const ids = new Set<number>();
  for (const body of bodies) {
    for (const m of body.matchAll(MENTION_RE)) ids.add(Number(m[1]));
  }
  return [...ids];
};

/** Pobiera tytuły ofert po ID (jedno zapytanie IN). Zwraca mapę id→tytuł. */
export const fetchOfferTitles = async (ids: number[]): Promise<Map<number, string>> => {
  const map = new Map<number, string>();
  if (ids.length === 0) return map;
  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, title FROM offers WHERE id IN (${placeholders})`,
    ids,
  );
  for (const r of rows) map.set(r.id as number, r.title as string);
  return map;
};

/** Mapuje wiersze wiadomości na MessageRow, dorabiając `mentions` z mapy tytułów. */
export const mapMessageRows = (rows: MessageDbRow[], titles: Map<number, string>): MessageRow[] =>
  rows.map((r) => {
    const ids = collectMentionIds([r.body]);
    return {
      id: r.id,
      conversationId: r.conversationId,
      senderId: r.senderId,
      body: r.body,
      createdAt: new Date(r.createdAt).toISOString(),
      mentions: ids.map((id) => ({ id, title: titles.get(id) ?? null })),
    };
  });
