import { apiGet, apiPost, apiSend } from './client';
import type {
  GenerateVariantsResult,
  MarketingChannel,
  MarketingGroup,
  MarketingGroupInput,
  MarketingPost,
  MarketingPostAction,
  MarketingPostInput,
  MarketingPostStatus,
  MarketingPostSummary,
  MarketingReply,
  ReplyGoal,
  ReplySuggestion,
} from '../types/models';

const BASE = '/api/admin/marketing';

// --- Studio treści
export const listMarketingPosts = (status?: MarketingPostStatus) =>
  apiGet<MarketingPostSummary[]>(`${BASE}/posts${status ? `?status=${status}` : ''}`);
export const getMarketingPost = (id: number) => apiGet<MarketingPost>(`${BASE}/posts/${id}`);
export const createMarketingPost = (input: MarketingPostInput) => apiPost<MarketingPost>(`${BASE}/posts`, input);
export const updateMarketingPost = (id: number, input: Partial<MarketingPostInput>) =>
  apiSend<MarketingPost>('PATCH', `${BASE}/posts/${id}`, input);
export const deleteMarketingPost = (id: number) => apiSend<null>('DELETE', `${BASE}/posts/${id}`);
export const generateMarketingVariants = (id: number, channels?: MarketingChannel[]) =>
  apiPost<GenerateVariantsResult>(`${BASE}/posts/${id}/generate`, channels ? { channels } : {});
export const saveMarketingVariant = (id: number, channel: MarketingChannel, body: string, groupId?: number | null) =>
  apiSend<MarketingPost>('PATCH', `${BASE}/posts/${id}/variants/${channel}`, { body, groupId });
export const marketingPostAction = (id: number, action: MarketingPostAction) =>
  apiPost<MarketingPost>(`${BASE}/posts/${id}/actions/${action}`, {});
export const markVariantPublished = (id: number, channel: MarketingChannel, url?: string) =>
  apiPost<MarketingPost>(`${BASE}/posts/${id}/variants/${channel}/published`, url ? { url } : {});

// --- Grupy
export const listMarketingGroups = () => apiGet<MarketingGroup[]>(`${BASE}/groups`);
export const createMarketingGroup = (input: MarketingGroupInput) => apiPost<{ id: number }>(`${BASE}/groups`, input);
export const updateMarketingGroup = (id: number, input: MarketingGroupInput) =>
  apiSend<null>('PUT', `${BASE}/groups/${id}`, input);
export const deleteMarketingGroup = (id: number) => apiSend<null>('DELETE', `${BASE}/groups/${id}`);

// --- Asystent odpowiedzi
export const generateReplies = (input: { postText: string; postUrl?: string; groupId?: number; goal: ReplyGoal }) =>
  apiPost<{ suggestions: ReplySuggestion[]; modelLabel: string }>(`${BASE}/replies/generate`, input);
export const listMarketingReplies = () => apiGet<MarketingReply[]>(`${BASE}/replies`);
export const saveMarketingReply = (input: { reply: string; postUrl?: string; groupId?: number }) =>
  apiPost<{ id: number }>(`${BASE}/replies`, input);
export const deleteMarketingReply = (id: number) => apiSend<null>('DELETE', `${BASE}/replies/${id}`);
