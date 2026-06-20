import { useEffect, useRef, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { geocodePublic } from '../../api/offers';
import { getLocation } from '../../api/location';
import { useAuth } from '../../core/auth/auth';
import type { GeocodeResult } from '../../api/location';

type Apply = (next: Partial<Record<string, string | null>>) => void;

/** Minimalny kształt filtrów potrzebny hookowi punktu — wspólny dla ofert i wydarzeń. */
export interface GeoApplied {
  point: { lat: number; lng: number } | null;
  km: number | null;
  loc: string;
  sort?: string; // oferty: 'newest'|'cheapest'|'nearest'; wydarzenia: brak (undefined)
}

// Domyślny promień (km) ustawiany po wyborze miejscowości, gdy użytkownik nie wybrał
// jeszcze innego w panelu — „miasto + najbliższa okolica".
const DEFAULT_KM = 10;
const SUGGEST_DEBOUNCE_MS = 300;
const SUGGEST_MIN_CHARS = 2;

/**
 * Zarządza PUNKTEM ODNIESIENIA filtra odległości oraz podpowiedziami miejscowości.
 * Zapisuje lat/lng/loc/km do URL przez `apply`. Wybór miejsca ustawia od razu promień
 * (DEFAULT_KM lub bieżący), żeby „sama miejscowość" realnie filtrowała oferty z okolicy.
 */
export const useGeoPoint = (applied: GeoApplied, apply: Apply) => {
  const { t } = useTranslation();
  const { status } = useAuth();
  const [resolving, setResolving] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [suggLoading, setSuggLoading] = useState(false);
  const prefilled = useRef(false);
  const mounted = useRef(true);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Każde zapytanie podpowiedzi dostaje numer; tylko odpowiedź najnowszego trafia do stanu
  // (inaczej spóźniona odpowiedź starszego zapytania nadpisałaby aktualną listę).
  const suggestSeq = useRef(0);
  // WAŻNE: ustawiamy `true` przy montażu, nie tylko `false` przy odmontowaniu —
  // inaczej cykl StrictMode (montaż→odmontuj→montaż w dev) zostawia `mounted.current`
  // na `false`, a wtedy strażniki po `await` blokują wszystkie aktualizacje stanu
  // (spinner podpowiedzi kręci się w nieskończoność).
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  // Prefill zapisanej lokalizacji zalogowanego — tylko gdy w URL nie ma jeszcze punktu.
  // Ustawia punkt + etykietę ORAZ domyślny promień (DEFAULT_KM), żeby od razu pokazać
  // okolicę użytkownika (nie cały katalog). Filtr można zdjąć krzyżykiem przy miejscowości.
  useEffect(() => {
    if (prefilled.current || applied.point || status !== 'authenticated') return;
    prefilled.current = true;
    void (async () => {
      try {
        const loc = await getLocation();
        if (loc.lat !== null && loc.lng !== null) {
          apply({
            lat: String(loc.lat),
            lng: String(loc.lng),
            loc: loc.address ?? '',
            km: String(DEFAULT_KM),
          });
        }
      } catch {
        /* brak lokalizacji = brak prefilla, nie przeszkadza w przeglądaniu */
      }
    })();
  }, [applied.point, status, apply]);

  /** Zapisuje wybrane miejsce + promień (DEFAULT_KM, chyba że użytkownik ma już inny). */
  const applyPlace = (r: GeocodeResult) =>
    apply({
      lat: String(r.lat),
      lng: String(r.lng),
      loc: r.label,
      km: String(applied.km ?? DEFAULT_KM),
    });

  /** Czyści miejscowość: punkt + etykieta + promień (+ uśpiony sort „najbliżej"). */
  const clearLocation = () => {
    setSuggestions([]);
    apply({
      lat: null,
      lng: null,
      loc: null,
      km: null,
      ...(applied.sort === 'nearest' ? { sort: null } : {}),
    });
  };

  /** Debounce'owane podpowiedzi miejscowości do dropdownu (geokoder). */
  const suggest = (text: string) => {
    const q = text.trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (q.length < SUGGEST_MIN_CHARS) {
      setSuggestions([]);
      setSuggLoading(false);
      return;
    }
    setSuggLoading(true);
    const seq = ++suggestSeq.current;
    debounceRef.current = setTimeout(() => {
      void (async () => {
        try {
          const results = await geocodePublic(q);
          if (!mounted.current || seq !== suggestSeq.current) return;
          setSuggestions(results);
        } catch {
          if (mounted.current && seq === suggestSeq.current) setSuggestions([]);
        } finally {
          if (mounted.current && seq === suggestSeq.current) setSuggLoading(false);
        }
      })();
    }, SUGGEST_DEBOUNCE_MS);
  };

  /** Wybór miejsca z listy podpowiedzi → ustawia punkt + promień i czyści podpowiedzi. */
  const selectPlace = (r: GeocodeResult) => {
    setSuggestions([]);
    applyPlace(r);
  };

  /** Fallback dla Enter/„Szukaj" bez wyboru z listy: geokoduje i bierze pierwszy wynik. */
  const submitText = async (text: string) => {
    const q = text.trim();
    if (!q) {
      clearLocation();
      return;
    }
    if (q === applied.loc) return; // bez zmian → nie przeładowujemy
    setResolving(true);
    try {
      const results = await geocodePublic(q);
      if (!mounted.current) return;
      const best = results[0];
      if (!best) {
        notifications.show({ color: 'red', message: t('browse.hero.locationNotFound') });
        return;
      }
      applyPlace(best);
    } catch {
      if (mounted.current) notifications.show({ color: 'red', message: t('browse.hero.geocodeFailed') });
    } finally {
      if (mounted.current) setResolving(false);
    }
  };

  /** Punkt z przeglądarki (GPS) — ustawia też promień, jak wybór miejscowości. */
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
          km: String(applied.km ?? DEFAULT_KM),
        });
        setResolving(false);
      },
      () => {
        notifications.show({ color: 'red', message: t('browse.hero.gpsFailed') });
        setResolving(false);
      },
    );
  };

  return { resolving, suggestions, suggLoading, suggest, selectPlace, submitText, clearLocation, setFromGps };
};
