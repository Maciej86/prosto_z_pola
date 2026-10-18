import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface MarketingReply {
  id: number;
  groupId: number | null;
  groupName: string | null;
  postUrl: string | null;
  reply: string;
  createdAt: string;
}

interface ReplyRow extends RowDataPacket {
  id: number;
  group_id: number | null;
  group_name: string | null;
  post_url: string | null;
  reply: string;
  created_at: Date;
}

/** Zapisuje NASZĄ odpowiedź (bez treści cudzego posta — tylko link do niego). */
export const save_marketing_reply = async (
  input: { reply: string; postUrl?: string; groupId?: number },
  userId: number,
): Promise<number> => {
  const [res] = await pool.execute<ResultSetHeader>(
    `INSERT INTO marketing_replies (group_id, post_url, reply, created_by) VALUES (:groupId, :postUrl, :reply, :userId)`,
    { groupId: input.groupId ?? null, postUrl: input.postUrl ?? null, reply: input.reply, userId },
  );
  return res.insertId;
};

export const list_marketing_replies = async (limit = 50): Promise<MarketingReply[]> => {
  const safe = Math.min(Math.max(1, Math.floor(limit)), 200);
  const [rows] = await pool.query<ReplyRow[]>(
    `SELECT r.id, r.group_id, g.name AS group_name, r.post_url, r.reply, r.created_at
     FROM marketing_replies r LEFT JOIN marketing_groups g ON g.id = r.group_id
     ORDER BY r.created_at DESC, r.id DESC LIMIT ${safe}`,
  );
  return rows.map((r) => ({
    id: r.id,
    groupId: r.group_id,
    groupName: r.group_name,
    postUrl: r.post_url,
    reply: r.reply,
    createdAt: new Date(r.created_at).toISOString(),
  }));
};

export const delete_marketing_reply = async (id: number): Promise<boolean> => {
  const [res] = await pool.execute<ResultSetHeader>('DELETE FROM marketing_replies WHERE id = :id', { id });
  return res.affectedRows > 0;
};
