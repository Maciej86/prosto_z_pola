import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import {
  approve_marketing_post,
  create_marketing_post,
  delete_marketing_post,
  get_marketing_post,
  list_marketing_posts,
  mark_variant_published,
  save_variant,
  transition_marketing_post,
  update_marketing_post,
  type VariantForCheck,
} from '../posts';
import { create_marketing_group, delete_marketing_group, get_marketing_group } from '../groups';
import { checkCompliance, hasBlockingIssues } from '../../../lib/marketing/compliance';
import { cleanupTestUsers, createTestUser } from '../../__test/fixtures';

// Własny użytkownik testowy jako autor/akceptujący — test nie zależy od kont w bazie dev.
let actorId = 0;
let groupId = 0;
const posts: number[] = [];

const findBlocked = (variants: VariantForCheck[]) =>
  variants
    .map((v) => ({ channel: v.channel, issues: checkCompliance(v.channel, v.body, 'Prosto z Pola') }))
    .filter((v) => hasBlockingIssues(v.issues));

const approve = (id: number) => approve_marketing_post(id, actorId, findBlocked);

const newPost = async (channels: Parameters<typeof create_marketing_post>[0]['channels'], extra: object = {}) => {
  const id = await create_marketing_post({ title: 'Test', brief: 'Fakty', channels, ...extra }, actorId);
  posts.push(id);
  return id;
};

beforeAll(async () => {
  actorId = await createTestUser('customer');
  groupId = await create_marketing_group({ name: 'Test: Nowy Tomyśl', url: 'https://facebook.com/groups/test', audience: 'mixed' });
});

afterAll(async () => {
  for (const id of posts) await delete_marketing_post(id);
  await delete_marketing_group(groupId);
  await cleanupTestUsers([actorId]);
});

describe('marketing posts', () => {
  it('tworzy post z pustymi wariantami wybranych kanałów; zmiana kanałów dokłada/usuwa warianty', async () => {
    const id = await newPost(['facebook_page', 'x']);
    expect((await get_marketing_post(id))?.variants.map((v) => v.channel)).toEqual(['facebook_page', 'x']);
    await update_marketing_post(id, { channels: ['facebook_page', 'facebook_group'] });
    expect((await get_marketing_post(id))?.variants.map((v) => v.channel)).toEqual(['facebook_page', 'facebook_group']);
  });

  it('cykl: akceptacja → publikacja wariantów → opublikowany; grupa dostaje datę posta', async () => {
    const id = await newPost(['facebook_page', 'facebook_group'], { plannedFor: '2027-05-20' });
    await save_variant(id, 'facebook_page', 'Truskawki dojrzały.', { aiModelLabel: 'M1' });
    await save_variant(id, 'facebook_group', 'Robię Prosto z Pola.', { groupId });

    expect(await mark_variant_published(id, 'facebook_page', null)).toBe('notApproved');
    expect(await approve(id)).toEqual({ result: 'ok' });
    expect(await transition_marketing_post(id, 'submit')).toBe('invalid'); // z 'approved' nie wolno

    expect(await mark_variant_published(id, 'facebook_page', 'https://facebook.com/p/1')).toBe('ok');
    expect((await get_marketing_post(id))?.status).toBe('approved');
    expect(await mark_variant_published(id, 'facebook_group', null)).toBe('ok');

    const post = await get_marketing_post(id);
    expect(post?.status).toBe('published');
    expect(post?.plannedFor).toBe('2027-05-20');
    expect(post?.variants[0]).toMatchObject({ aiModelLabel: 'M1', publishedUrl: 'https://facebook.com/p/1' });
    expect((await get_marketing_group(groupId))?.lastPostedAt).not.toBeNull();
    expect((await list_marketing_posts('published')).some((p) => p.id === id)).toBe(true);
  });

  it('realna zmiana treści cofa akceptację; zapis bez zmian, termin i wybór grupy — nie', async () => {
    const id = await newPost(['linkedin', 'facebook_group']);
    await save_variant(id, 'linkedin', 'Tekst');
    await save_variant(id, 'facebook_group', 'Robię Prosto z Pola.');
    expect(await approve(id)).toEqual({ result: 'ok' });

    // te same fakty i kanały + nowy termin → zostaje zaakceptowany
    await update_marketing_post(id, { brief: 'Fakty', channels: ['facebook_group', 'linkedin'], plannedFor: '2027-06-01', title: 'Nowy tytuł' });
    expect((await get_marketing_post(id))?.status).toBe('approved');
    // sam wybór grupy (ten sam tekst) → zostaje zaakceptowany
    await save_variant(id, 'facebook_group', 'Robię Prosto z Pola.', { groupId });
    expect((await get_marketing_post(id))?.status).toBe('approved');
    // zmiana tekstu → szkic
    await save_variant(id, 'linkedin', 'Nowy tekst');
    expect((await get_marketing_post(id))?.status).toBe('draft');
    // zmiana faktów → szkic
    expect(await approve(id)).toEqual({ result: 'ok' });
    await update_marketing_post(id, { brief: 'Inne fakty' });
    expect((await get_marketing_post(id))?.status).toBe('draft');
  });

  it('edycja opublikowanego posta wymaga ponownej akceptacji i zdejmuje znacznik publikacji wariantu', async () => {
    const id = await newPost(['x']);
    await save_variant(id, 'x', 'Truskawki dojrzały.');
    await approve(id);
    await mark_variant_published(id, 'x', null);
    expect((await get_marketing_post(id))?.status).toBe('published');

    await save_variant(id, 'x', 'Ekologiczne truskawki');
    const post = await get_marketing_post(id);
    expect(post?.status).toBe('draft');
    expect(post?.variants[0].publishedAt).toBeNull();
    expect(await mark_variant_published(id, 'x', null)).toBe('notApproved');
  });

  it('akceptacja zablokowana, gdy tekst łamie zasady (atomowo, na aktualnej treści)', async () => {
    const id = await newPost(['facebook_page']);
    await save_variant(id, 'facebook_page', 'Eko jabłka najtaniej');
    const r = await approve(id);
    expect(r.result).toBe('blocked');
    expect((await get_marketing_post(id))?.status).toBe('draft');
    expect(await approve(999_999_999)).toEqual({ result: 'notFound' });
  });
});
