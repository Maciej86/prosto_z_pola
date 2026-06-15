import { apiGet, apiPost } from './client';
import type { Review, ReviewVerdict } from '../types/models';

export interface UpsertReviewInput {
  farmerId: number;
  verdict: ReviewVerdict;
  comment?: string;
}

/** Opinie napisane O zalogowanym użytkowniku (zakładka „o mnie"). */
export const listReviewsAboutMe = () => apiGet<Review[]>('/api/reviews/about-me');

/** Opinie napisane PRZEZ zalogowanego użytkownika (zakładka „napisane przeze mnie"). */
export const listReviewsByMe = () => apiGet<Review[]>('/api/reviews/mine');

/** Moja istniejąca opinia o danym rolniku (prefill modala) lub null. */
export const getMyReviewForFarmer = (farmerId: number) =>
  apiGet<Review | null>(`/api/reviews/for-farmer/${farmerId}`);

/** Wystaw lub zaktualizuj opinię o rolniku (autora ustala backend z sesji). */
export const upsertReview = (input: UpsertReviewInput) => apiPost<null>('/api/reviews', input);
