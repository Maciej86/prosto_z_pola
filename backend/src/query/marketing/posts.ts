import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../../db/pool.js';
import type {
  MarketingChannel,
  MarketingPostCreateInput,
  MarketingPostUpdateInput,
} from '../../config/schemas.js';

export type MarketingPostStatus = 'draft' | 'review' | 'approved' | 'published' | 'archived';

export interface MarketingVariant {
  channel: MarketingChannel;
  body: string;
  aiModelLabel: string | null;
  groupId: number | null;
  publishedAt: string | null;
  publishedUrl: string | null;
}

export interface MarketingPostSummary {
  id: number;
  title: string;
  status: MarketingPostStatus;
  plannedFor: string | null;
  channels: MarketingChannel[];
  publishedChannels: MarketingChannel[];
  updatedAt: string;
}

export interface MarketingPost extends Omit<MarketingPostSummary, 'channels' | 'publishedChannels'> {
  brief: string;
  linkPath: string | null;
  utmCampaign: string | null;
  radarItemId: number | null;
  approvedAt: string | null;
  variants: MarketingVariant[];
}

interface PostRow extends RowDataPacket {
  id: number;
  title: string;
  brief: string;
  link_path: string | null;
  utm_campaign: string | null;
  status: MarketingPostStatus;
  planned_for: string | null;
  radar_item_id: number | null;
  approved_at: Date | null;
  updated_at: Date;
}
interface SummaryRow extends RowDataPacket {
  id: number;
  title: string;
  status: MarketingPostStatus;
  planned_for: string | null;
  updated_at: Date;
  channels: string | null;
  published: string | null;
}
interface VariantRow extends RowDataPacket {
  channel: MarketingChannel;
  body: string;
  ai_model_label: string | null;
  group_id: number | null;
  published_at: Date | null;
  published_url: string | null;
}

const iso = (d: Date | null): string | null => (d ? new Date(d).toISOString() : null);
const splitList = (v: string | null): MarketingChannel[] => (v ? (v.split(',') as MarketingChannel[]) : []);
// DATE jako 'YYYY-MM-DD' wprost z MySQL (bez przesunięć strefy w JS Date).
const PLANNED = `DATE_FORMAT(planned_for, '%Y-%m-%d') AS planned_for`;

/** Lista postów (opcjonalnie wg statusu), najbliższe zaplanowane najpierw, potem najnowsze. */
export const list_marketing_posts = async (status?: MarketingPostStatus): Promise<MarketingPostSummary[]> => {
  const [rows] = await pool.query<SummaryRow[]>(
    `SELECT p.id, p.title, p.status, DATE_FORMAT(p.planned_for, '%Y-%m-%d') AS planned_for, p.updated_at,
            GROUP_CONCAT(v.channel ORDER BY v.channel) AS channels,
            GROUP_CONCAT(CASE WHEN v.published_at IS NOT NULL THEN v.channel END ORDER BY v.channel) AS published
     FROM marketing_posts p
     LEFT JOIN marketing_post_variants v ON v.post_id = p.id
     ${status ? 'WHERE p.status = :status' : "WHERE p.status <> 'archived'"}
     GROUP BY p.id
     ORDER BY p.planned_for IS NULL, p.planned_for, p.updated_at DESC
     LIMIT 200`,
    { status: status ?? null },
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    plannedFor: r.planned_for,
    channels: splitList(r.channels),
    publishedChannels: splitList(r.published),
    updatedAt: new Date(r.updated_at).toISOString(),
  }));
};

export const get_marketing_post = async (id: number): Promise<MarketingPost | null> => {
  const [[post]] = await pool.query<PostRow[]>(
    `SELECT id, title, brief, link_path, utm_campaign, status, ${PLANNED}, radar_item_id, approved_at, updated_at
     FROM marketing_posts WHERE id = :id`,
    { id },
  );
  if (!post) return null;
  const [variants] = await pool.query<VariantRow[]>(
    `SELECT channel, body, ai_model_label, group_id, published_at, published_url
     FROM marketing_post_variants WHERE post_id = :id
     ORDER BY FIELD(channel, 'facebook_page', 'instagram', 'linkedin', 'x', 'facebook_group')`,
    { id },
  );
  return {
    id: post.id,
    title: post.title,
    brief: post.brief,
    linkPath: post.link_path,
    utmCampaign: post.utm_campaign,
    status: post.status,
    plannedFor: post.planned_for,
    radarItemId: post.radar_item_id,
    approvedAt: iso(post.approved_at),
    updatedAt: new Date(post.updated_at).toISOString(),
    variants: variants.map((v) => ({
      channel: v.channel,
      body: v.body,
      aiModelLabel: v.ai_model_label,
      groupId: v.group_id,
      publishedAt: iso(v.published_at),
      publishedUrl: v.published_url,
    })),
  };
};

/** Ustawia zestaw kanałów posta: dokłada puste warianty, usuwa niewybrane. */
const syncChannels = async (conn: PoolConnection, postId: number, channels: MarketingChannel[]): Promise<void> => {
  await conn.query(
    `DELETE FROM marketing_post_variants WHERE post_id = :postId AND channel NOT IN (:channels)`,
    { postId, channels },
  );
  for (const channel of channels) {
    await conn.execute(
      `INSERT IGNORE INTO marketing_post_variants (post_id, channel, body) VALUES (:postId, :channel, '')`,
      { postId, channel },
    );
  }
};

export const create_marketing_post = async (input: MarketingPostCreateInput, userId: number): Promise<number> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [res] = await conn.execute<ResultSetHeader>(
      `INSERT INTO marketing_posts (title, brief, link_path, utm_campaign, planned_for, radar_item_id, created_by)
       VALUES (:title, :brief, :linkPath, :utm, :planned, :radar, :userId)`,
      {
        title: input.title,
        brief: input.brief,
        linkPath: input.linkPath ?? null,
        utm: input.utmCampaign ?? null,
        planned: input.plannedFor ?? null,
        radar: input.radarItemId ?? null,
        userId,
      },
    );
    await syncChannels(conn, res.insertId, input.channels);
    if (input.radarItemId) {
      await conn.execute(`UPDATE radar_items SET status = 'used' WHERE id = :id`, { id: input.radarItemId });
    }
    await conn.commit();
    return res.insertId;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

/**
 * Edycja posta. Zmiana treści/kanałów zaakceptowanego posta cofa go do szkicu
 * (akceptacja dotyczy konkretnej treści — po zmianie trzeba ją powtórzyć).
 */
export const update_marketing_post = async (id: number, input: MarketingPostUpdateInput): Promise<boolean> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[row]] = await conn.query<RowDataPacket[]>('SELECT id FROM marketing_posts WHERE id = :id FOR UPDATE', { id });
    if (!row) {
      await conn.rollback();
      return false;
    }
    const sets: string[] = [];
    const params: Record<string, string | number | null> = { id };
    if (input.title !== undefined) { sets.push('title = :title'); params.title = input.title; }
    if (input.brief !== undefined) { sets.push('brief = :brief'); params.brief = input.brief; }
    if (input.linkPath !== undefined) { sets.push('link_path = :linkPath'); params.linkPath = input.linkPath; }
    if (input.utmCampaign !== undefined) { sets.push('utm_campaign = :utm'); params.utm = input.utmCampaign; }
    if (input.plannedFor !== undefined) { sets.push('planned_for = :planned'); params.planned = input.plannedFor; }
    const contentChanged = input.brief !== undefined || input.channels !== undefined;
    if (contentChanged) sets.push(`status = IF(status = 'approved', 'draft', status)`);
    if (sets.length > 0) await conn.execute(`UPDATE marketing_posts SET ${sets.join(', ')} WHERE id = :id`, params);
    if (input.channels) await syncChannels(conn, id, input.channels);
    await conn.commit();
    return true;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

export const delete_marketing_post = async (id: number): Promise<boolean> => {
  const [res] = await pool.execute<ResultSetHeader>('DELETE FROM marketing_posts WHERE id = :id', { id });
  return res.affectedRows > 0;
};

/** Zapis treści wariantu (ręcznie albo z AI). Zmiana treści zaakceptowanego posta → szkic. */
export const save_variant = async (
  postId: number,
  channel: MarketingChannel,
  body: string,
  opts: { aiModelLabel?: string | null; groupId?: number | null } = {},
): Promise<boolean> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [res] = await conn.execute<ResultSetHeader>(
      `UPDATE marketing_post_variants
          SET body = :body,
              ai_model_label = :label
              ${opts.groupId !== undefined ? ', group_id = :groupId' : ''}
        WHERE post_id = :postId AND channel = :channel`,
      { postId, channel, body, label: opts.aiModelLabel ?? null, groupId: opts.groupId ?? null },
    );
    if (res.affectedRows === 0) {
      await conn.rollback();
      return false;
    }
    await conn.execute(
      `UPDATE marketing_posts SET status = IF(status = 'approved', 'draft', status), updated_at = NOW() WHERE id = :postId`,
      { postId },
    );
    await conn.commit();
    return true;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

/** Dozwolone przejścia statusu (akcje w panelu). */
const TRANSITIONS: Record<string, { from: MarketingPostStatus[]; to: MarketingPostStatus }> = {
  submit: { from: ['draft'], to: 'review' },
  approve: { from: ['draft', 'review'], to: 'approved' },
  reopen: { from: ['review', 'approved', 'archived'], to: 'draft' },
  archive: { from: ['draft', 'review', 'approved', 'published'], to: 'archived' },
};
export type PostAction = keyof typeof TRANSITIONS;
export const isPostAction = (v: string): v is PostAction => v in TRANSITIONS;

/** Zmienia status zgodnie z TRANSITIONS. 'invalid' = akcja niedozwolona z obecnego stanu. */
export const transition_marketing_post = async (
  id: number,
  action: PostAction,
  userId: number,
): Promise<'ok' | 'notFound' | 'invalid'> => {
  const t = TRANSITIONS[action];
  const [res] = await pool.query<ResultSetHeader>(
    `UPDATE marketing_posts
        SET status = :to
            ${action === 'approve' ? ', approved_by = :userId, approved_at = NOW()' : ''}
      WHERE id = :id AND status IN (:from)`,
    { id, to: t.to, from: t.from, userId },
  );
  if (res.affectedRows > 0) return 'ok';
  const [[row]] = await pool.query<RowDataPacket[]>('SELECT id FROM marketing_posts WHERE id = :id', { id });
  return row ? 'invalid' : 'notFound';
};

/**
 * Oznacza wariant jako opublikowany (etap 1: ręcznie, po skopiowaniu). Gdy wszystkie warianty
 * są opublikowane → post 'published'. Wariant do grupy aktualizuje „ostatni post” w grupie.
 */
export const mark_variant_published = async (
  postId: number,
  channel: MarketingChannel,
  url: string | null,
): Promise<'ok' | 'notFound' | 'notApproved'> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[post]] = await conn.query<RowDataPacket[]>(
      'SELECT status FROM marketing_posts WHERE id = :postId FOR UPDATE',
      { postId },
    );
    if (!post) {
      await conn.rollback();
      return 'notFound';
    }
    if (post.status !== 'approved' && post.status !== 'published') {
      await conn.rollback();
      return 'notApproved';
    }
    const [res] = await conn.execute<ResultSetHeader>(
      `UPDATE marketing_post_variants SET published_at = NOW(), published_url = :url
        WHERE post_id = :postId AND channel = :channel`,
      { postId, channel, url },
    );
    if (res.affectedRows === 0) {
      await conn.rollback();
      return 'notFound';
    }
    if (channel === 'facebook_group') {
      await conn.execute(
        `UPDATE marketing_groups g JOIN marketing_post_variants v ON v.group_id = g.id
            SET g.last_posted_at = NOW()
          WHERE v.post_id = :postId AND v.channel = 'facebook_group'`,
        { postId },
      );
    }
    await conn.execute(
      `UPDATE marketing_posts SET status = 'published'
        WHERE id = :postId
          AND NOT EXISTS (SELECT 1 FROM marketing_post_variants WHERE post_id = :postId AND published_at IS NULL)`,
      { postId },
    );
    await conn.commit();
    return 'ok';
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
