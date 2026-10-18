import { describe, it, expect } from 'vitest';
import { channelLength, composeUrl, daysSince, prefillsText } from '../channels';
import { moveItem } from '../../ai/useAiModels';
import { groupByMonth } from '../../studio/useStudioList';
import { toPostInput } from '../../studio/usePostMetaForm';
import { mergeDrafts } from '../../studio/usePostEditor';
import { summarizeRun } from '../../radar/useRadar';
import { buildBookmarklet } from '../../assistant/bookmarklet';
import type { MarketingPost, MarketingPostSummary } from '../../../../../types/models';

const post = (bodies: Record<string, string>): MarketingPost => ({
  id: 1, title: 't', brief: 'b', linkPath: null, utmCampaign: null, status: 'draft', plannedFor: null,
  radarItemId: null, approvedAt: null, updatedAt: '2026-10-18T10:00:00Z',
  variants: Object.entries(bodies).map(([channel, body]) => ({
    channel: channel as MarketingPost['variants'][number]['channel'], body, aiModelLabel: null, groupId: null,
    publishedAt: null, publishedUrl: null, link: null, issues: [],
  })),
});

describe('marketing: logika frontu', () => {
  it('X liczy link jako 23 znaki; składa adres z gotowym tekstem', () => {
    expect(channelLength('x', 'Hej https://zielonamiedza.pl/kupuj?utm_source=x')).toBe(4 + 23);
    expect(composeUrl('x', 'Truskawki & maliny')).toBe('https://x.com/intent/post?text=Truskawki%20%26%20maliny');
    expect(composeUrl('linkedin', 'a b')).toContain('shareActive=true&text=a%20b');
    expect(composeUrl('facebook_group', 'x', 'https://facebook.com/groups/1')).toBe('https://facebook.com/groups/1');
    expect(composeUrl('facebook_group', 'x', null)).toBeNull();
    expect(prefillsText('instagram')).toBe(false);
  });

  it('daysSince liczy pełne dni', () => {
    expect(daysSince('2026-10-01T00:00:00Z', Date.parse('2026-10-18T12:00:00Z'))).toBe(17);
    expect(daysSince(null)).toBeNull();
  });

  it('moveItem przesuwa i pilnuje granic', () => {
    expect(moveItem([1, 2, 3], 2, -1)).toEqual([1, 3, 2]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });

  it('groupByMonth grupuje kolejne posty z tego samego miesiąca', () => {
    const p = (id: number, plannedFor: string | null) => ({ id, plannedFor } as MarketingPostSummary);
    expect(groupByMonth([p(1, '2027-05-02'), p(2, '2027-05-20'), p(3, '2027-06-01'), p(4, null)]).map((g) => [g.key, g.posts.length]))
      .toEqual([['2027-05', 2], ['2027-06', 1], [null, 1]]);
  });

  it('toPostInput zamienia puste pola na null i normalizuje kampanię', () => {
    expect(toPostInput({ title: ' T ', brief: ' B ', linkPath: '', utmCampaign: 'Lato-2027', plannedFor: null, channels: ['x'] }))
      .toEqual({ title: 'T', brief: 'B', linkPath: null, utmCampaign: 'lato-2027', plannedFor: null, channels: ['x'] });
  });

  it('mergeDrafts zachowuje niezapisane zmiany w kanałach, których akcja nie dotyczyła', () => {
    const before = post({ facebook_page: 'stary FB', x: 'stary X' });
    const after = post({ facebook_page: 'stary FB', x: 'nowy X z AI' });
    const drafts = { facebook_page: 'moja poprawka FB', x: 'moja poprawka X' };
    expect(mergeDrafts(after, before, drafts, ['x'])).toEqual({ facebook_page: 'moja poprawka FB', x: 'nowy X z AI' });
    expect(mergeDrafts(after, before, drafts, 'all')).toEqual({ facebook_page: 'stary FB', x: 'nowy X z AI' });
  });

  it('summarizeRun i zakładka', () => {
    expect(summarizeRun([{ sourceId: 1, status: 'ok', found: 3 }, { sourceId: 2, status: 'blocked', found: 0 }])).toEqual({ found: 3, failed: 1 });
    const code = buildBookmarklet('https://zielonamiedza.pl');
    expect(code.startsWith('javascript:')).toBe(true);
    expect(code).toContain("https://zielonamiedza.pl/admin/asystent?url=");
  });
});
