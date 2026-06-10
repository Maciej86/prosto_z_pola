import { apiGet } from './client';
import type { Offer } from '../types/models';

// Wywołania API dotyczące ofert (endpointy backendu powstaną wkrótce).
export const getOffers = () => apiGet<Offer[]>('/api/offers');

export const getOffer = (id: number) => apiGet<Offer>(`/api/offers/${id}`);
