import { apiGet, apiPost, apiSend } from './client';
import type { AiModel, AiModelInput, AiModelWithKey, AiTestResult } from '../types/models';

/** Modele AI (panel admina). Lista NIE zawiera kluczy; klucz zwraca tylko getAiModel (formularz edycji). */
export const listAiModels = () => apiGet<AiModel[]>('/api/admin/ai/models');
export const getAiModel = (id: number) => apiGet<AiModelWithKey>(`/api/admin/ai/models/${id}`);
export const createAiModel = (input: AiModelInput) => apiPost<{ id: number }>('/api/admin/ai/models', input);
export const updateAiModel = (id: number, input: Partial<AiModelInput>) =>
  apiSend<null>('PATCH', `/api/admin/ai/models/${id}`, input);
export const deleteAiModel = (id: number) => apiSend<null>('DELETE', `/api/admin/ai/models/${id}`);
export const reorderAiModels = (ids: number[]) => apiSend<null>('PUT', '/api/admin/ai/models/order', { ids });
export const testAiModel = (id: number) => apiPost<AiTestResult>(`/api/admin/ai/models/${id}/test`, {});
