import { apiGet } from './client';
import type { AdminAnalyticsReport, StatsPeriod } from '../types/models';

/** Raport analityki zdarzeń (track()) za 7/30/90 dni — panel admina. */
export const getAdminAnalytics = (days: StatsPeriod) =>
  apiGet<AdminAnalyticsReport>(`/api/admin/analytics?days=${days}`);
