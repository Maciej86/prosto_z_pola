import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../../db/pool';
import {
  create_marketing_post,
  delete_marketing_post,
  get_marketing_post,
  list_marketing_posts,
  mark_variant_published,
  save_variant,
  transition_marketing_post,
  update_marketing_post,
} from '../posts';
import { create_marketing_group, delete_marketing_group, get_marketing_group } from '../groups';

let adminId = 0;
const posts: number[] = [];
let groupId = 0;

beforeAll(async () => {
  const [[u]] = await pool.query<RowDataPacket[]>("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
  adminId = u?.id ?? 0;
  groupId = await create_marketing_group({ name: 'Test: Nowy Tomyśl', url: 'https://facebook.com/groups/test', audience: 'mixed' });
});

afterAll(async () => {
  for (const id of posts) await delete_marketing_post(id);
  await delete_marketing_group(groupId);
});

describe('marketing posts', () => {
  it('tworzy post z pustymi wariantami wybranych kanałów; zmiana kanałów dokłada/usuwa warianty', async () => {
    const id = await create_marketing_post({ title: 'Test truskawki', brief: 'Fakty', channels: ['facebook_page', 'x'] }, adminId);
    posts.push(id);
    let post = await get_marketing_post(id);
    expect(post?.variants.map((v) => v.channel)).toEqual(['facebook_page', 'x']);

    await update_marketing_post(id, { channels: ['facebook_page', 'facebook_group'] });
    post = await get_marketing_post(id);
    expect(post?.variants.map((v) => v.channel)).toEqual(['facebook_page', 'facebook_group']);
  });

  it('cykl: szkic → akceptacja → publikacja wariantów → post opublikowany; grupa dostaje datę posta', async () => {
    const id = await create_marketing_post(
      { title: 'Test cykl', brief: 'Fakty', channels: ['facebook_page', 'facebook_group'], plannedFor: '2027-05-20' },
      adminId,
    );
    posts.push(id);
    await save_variant(id, 'facebook_page', 'Truskawki dojrzały.', { aiModelLabel: 'M1' });
    await save_variant(id, 'facebook_group', 'Robię Prosto z Pola.', { groupId });

    expect(await mark_variant_published(id, 'facebook_page', null)).toBe('notApproved');
    expect(await transition_marketing_post(id, 'approve', adminId)).toBe('ok');
    expect(await transition_marketing_post(id, 'submit', adminId)).toBe('invalid'); // z 'approved' nie wolno

    expect(await mark_variant_published(id, 'facebook_page', 'https://facebook.com/p/1')).toBe('ok');
    expect((await get_marketing_post(id))?.status).toBe('approved'); // grupa jeszcze nie
    expect(await mark_variant_published(id, 'facebook_group', null)).toBe('ok');

    const post = await get_marketing_post(id);
    expect(post?.status).toBe('published');
    expect(post?.plannedFor).toBe('2027-05-20');
    expect(post?.variants[0]).toMatchObject({ aiModelLabel: 'M1', publishedUrl: 'https://facebook.com/p/1' });
    expect((await get_marketing_group(groupId))?.lastPostedAt).not.toBeNull();
    expect((await list_marketing_posts('published')).some((p) => p.id === id)).toBe(true);
  });

  it('zmiana treści zaakceptowanego posta cofa go do szkicu', async () => {
    const id = await create_marketing_post({ title: 'Test cofanie', brief: 'Fakty', channels: ['linkedin'] }, adminId);
    posts.push(id);
    await save_variant(id, 'linkedin', 'Tekst');
    await transition_marketing_post(id, 'approve', adminId);
    await save_variant(id, 'linkedin', 'Nowy tekst');
    expect((await get_marketing_post(id))?.status).toBe('draft');
  });
});
