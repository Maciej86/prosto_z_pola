import { apiGet } from './client';
import type { AdminStatsSummary, AdminStatsTrends, StatsPeriod } from '../types/models';

/** Zbiorcze liczby „stan teraz" dla panelu admina. */
export const getAdminStatsSummary = () =>
  apiGet<AdminStatsSummary>('/api/admin/stats/summary');

/** Dzienne trendy dla wybranego okresu (7/30/90 dni). */
export const getAdminStatsTrends = (days: StatsPeriod) =>
  apiGet<AdminStatsTrends>(`/api/admin/stats/trends?days=${days}`);
