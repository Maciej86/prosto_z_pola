import type { MarketingPostStatus } from '../../../../types/models';

/** Kolory plakietek statusu posta (lista Studia i edytor). */
export const STATUS_COLORS: Record<MarketingPostStatus, string> = {
  draft: 'gray',
  review: 'yellow',
  approved: 'forest',
  published: 'blue',
  archived: 'dark',
};
