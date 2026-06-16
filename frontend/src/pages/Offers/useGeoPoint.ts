import { useEffect, useRef, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { geocodePublic } from '../../api/offers';
import { getLocation } from '../../api/location';
import { useAuth } from '../../core/auth/auth';
import type { AppliedFilters } from './catalogParams';

type Apply = (next: Partial<Record<string, string | null>>) => void;

// Zarządza PUNKTEM ODNIESIENIA filtra odległości. Zapisuje lat/lng/loc do URL przez `apply`.
export const useGeoPoint = (applied: AppliedFilters, apply: Apply) => {
  const { t } = useTranslation();
  const { status } = useAuth();
  const [resolving, setResolving] = useState(false);
  const prefilled = useRef(false);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  // Prefill zapisanej lokalizacji zalogowanego — tylko gdy w URL nie ma jeszcze punktu.
  useEffect(() => {
    if (prefilled.current || applied.point || status !== 'authenticated') return;
    prefilled.current = true;
    void (async () => {
      try {
        const loc = await getLocation();
        if (loc.lat !== null && loc.lng !== null) {
          apply({ lat: String(loc.lat), lng: String(loc.lng), loc: loc.address ?? '' });
        }
      } catch {
        /* brak lokalizacji = brak prefilla, nie przeszkadza w przeglądaniu */
      }
    })();
  }, [applied.point, status, apply]);

  /** Geokoduje wpisaną miejscowość i ustawia punkt (pierwszy wynik). */
  const setFromQuery = async (query: string) => {
    const q = query.trim();
    if (!q) {
      // Usuwając punkt kasujemy też `sort=nearest` z URL — inaczej zostałby tam „uśpiony"
      // i odżyłby przy następnym wpisaniu miejscowości, zaskakując użytkownika.
      apply({
        lat: null,
        lng: null,
        loc: null,
        ...(applied.sort === 'nearest' ? { sort: null } : {}),
      });
      return;
    }
    setResolving(true);
    try {
      const results = await geocodePublic(q);
      if (!mounted.current) return;
      const best = results[0];
      if (!best) {
        notifications.show({ color: 'red', message: t('browse.hero.locationNotFound') });
        return;
      }
      apply({ lat: String(best.lat), lng: String(best.lng), loc: q });
    } catch {
      if (mounted.current) notifications.show({ color: 'red', message: t('browse.hero.geocodeFailed') });
    } finally {
      if (mounted.current) setResolving(false);
    }
  };

  /** Punkt z przeglądarki (GPS). */
  const setFromGps = () => {
    if (!('geolocation' in navigator)) {
      notifications.show({ color: 'red', message: t('browse.hero.gpsFailed') });
      return;
    }
    setResolving(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        apply({
          lat: String(pos.coords.latitude),
          lng: String(pos.coords.longitude),
          loc: t('browse.hero.myLocationLabel'),
        });
        setResolving(false);
      },
      () => {
        notifications.show({ color: 'red', message: t('browse.hero.gpsFailed') });
        setResolving(false);
      },
    );
  };

  return { resolving, setFromQuery, setFromGps };
};
