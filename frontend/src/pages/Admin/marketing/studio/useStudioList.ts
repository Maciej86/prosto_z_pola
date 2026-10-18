import { useCallback, useMemo, useState } from 'react';
import { listMarketingPosts } from '../../../../api/marketing';
import type { MarketingPostStatus, MarketingPostSummary } from '../../../../types/models';
import { monthKey } from './linkOptions';
import { useRemote } from '../shared/useRemote';

export type StudioFilter = 'active' | MarketingPostStatus;

export interface MonthGroup { key: string | null; posts: MarketingPostSummary[] }

/** Grupy miesięcy w kolejności z API (zaplanowane rosnąco, „bez terminu” na końcu). */
export const groupByMonth = (posts: MarketingPostSummary[]): MonthGroup[] => {
  const groups: MonthGroup[] = [];
  for (const p of posts) {
    const key = monthKey(p.plannedFor);
    const last = groups.at(-1);
    if (last && last.key === key) last.posts.push(p);
    else groups.push({ key, posts: [p] });
  }
  return groups;
};

/** Lista postów Studia z filtrem statusu (domyślnie: wszystkie poza archiwum). */
export const useStudioList = () => {
  const [filter, setFilter] = useState<StudioFilter>('active');
  const [creating, setCreating] = useState(false);
  const fetcher = useCallback(() => listMarketingPosts(filter === 'active' ? undefined : filter), [filter]);
  const { data: posts, loading, error, reload } = useRemote<MarketingPostSummary[]>(fetcher, []);

  const groups = useMemo(() => groupByMonth(posts), [posts]);

  return { filter, setFilter, posts, groups, loading, error, creating, setCreating, reload };
};
