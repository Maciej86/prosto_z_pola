import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { notifications } from '@mantine/notifications';
import { geocodePublic } from '../../../api/offers';
import type { GeocodeResult } from '../../../api/location';
import { buildCatalogHref, type CatalogKm } from '../logic/catalogLink';
import { track } from '../../../core/analytics/track';

const SUGGEST_DEBOUNCE_MS = 300;
const SUGGEST_MIN_CHARS = 2;

/**
 * Wyszukiwarka na landingach — ten sam `HeroSearchBar` co w katalogu, ale zamiast filtrować
 * w miejscu przenosi do katalogu `/` z frazą, punktem i promieniem (katalog sam je odczyta).
 * `source` trafia do pomiaru (która strona/sekcja).
 */
export const useLandingSearch = (source: string, km: CatalogKm = 25) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [suggLoading, setSuggLoading] = useState(false);
  const [resolving, setResolving] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  const go = (q: string, place: GeocodeResult | null, viaGps = false) => {
    track('lp_search', { source, gps: viaGps, hasQuery: q.length > 0, hasPlace: place !== null, km });
    navigate(
      buildCatalogHref(place ? { q, lat: place.lat, lng: place.lng, loc: place.label, km } : { q }),
    );
  };

  /** Podpowiedzi miejscowości (debounce) — jak w katalogu. */
  const onLocInput = (text: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = text.trim();
    if (q.length < SUGGEST_MIN_CHARS) {
      setSuggestions([]);
      setSuggLoading(false);
      return;
    }
    setSuggLoading(true);
    const mine = ++seq.current;
    debounceRef.current = setTimeout(() => {
      void geocodePublic(q)
        .then((r) => {
          if (mine === seq.current) setSuggestions(r);
        })
        .catch(() => {
          if (mine === seq.current) setSuggestions([]);
        })
        .finally(() => {
          if (mine === seq.current) setSuggLoading(false);
        });
    }, SUGGEST_DEBOUNCE_MS);
  };

  const onSelectPlace = (r: GeocodeResult) => {
    setSuggestions([]);
    go('', r);
  };

  /** „Szukaj”: fraza + (opcjonalnie) miejscowość — pierwszy wynik geokodera. */
  const onSubmit = async (q: string, loc: string) => {
    const place = loc.trim();
    if (!place) {
      go(q, null);
      return;
    }
    setResolving(true);
    try {
      const results = await geocodePublic(place);
      if (!results[0]) {
        notifications.show({ color: 'red', message: t('browse.hero.locationNotFound') });
        return;
      }
      go(q, results[0]);
    } catch {
      notifications.show({ color: 'red', message: t('browse.hero.geocodeFailed') });
    } finally {
      setResolving(false);
    }
  };

  /** „Użyj mojej lokalizacji” (GPS). */
  const locateMe = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      notifications.show({ color: 'red', message: t('browse.hero.gpsFailed') });
      return;
    }
    setResolving(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setResolving(false);
        go('', { lat: pos.coords.latitude, lng: pos.coords.longitude, label: t('browse.hero.myLocationLabel') }, true);
      },
      () => {
        setResolving(false);
        notifications.show({ color: 'red', message: t('browse.hero.gpsFailed') });
      },
    );
  };

  return { suggestions, suggLoading, resolving, onLocInput, onSelectPlace, onSubmit, locateMe };
};
