import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { geocodePublic } from '../../api/offers';
import type { GeocodeResult } from '../../api/location';

// Domyślny promień po wyborze miejscowości (jak w katalogu: „miasto + okolica").
const DEFAULT_KM = 10;
const SUGGEST_DEBOUNCE_MS = 300;
const SUGGEST_MIN_CHARS = 2;

interface PendingPoint {
  lat: number;
  lng: number;
  label: string;
}

/**
 * GLOBALNA wyszukiwarka na stronie gospodarstwa — TAKA SAMA jak w katalogu (fraza +
 * miejscowość z autouzupełnianiem + GPS), ale akcje kończą się NAWIGACJĄ do katalogu `/`
 * z parametrami (lat/lng/loc/km/q). Wybór miejsca/GPS zapamiętujemy lokalnie i łączymy
 * z frazą dopiero przy „Szukaj" (Enter), żeby nie zgubić wpisanej frazy.
 */
export const useFarmerSearch = (basePath: '/' | '/wydarzenia' = '/') => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [resolving, setResolving] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [suggLoading, setSuggLoading] = useState(false);
  const point = useRef<PendingPoint | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Numer zapytania — do stanu trafia tylko odpowiedź najnowszego (anti-race).
  const suggestSeq = useRef(0);
  // Strażnik odmontowania (jak w useGeoPoint): blokuje setState po await/po unmount i
  // czyści wiszący timeout debounce. Ustawiamy `true` przy montażu, by przeżyć cykl
  // StrictMode (montaż→odmontuj→montaż w dev) — inaczej guard zostałby na `false`.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  /** Buduje URL katalogu z frazy + punktu i nawiguje (puste → samo `/`). */
  const go = (q: string, p: PendingPoint | null) => {
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    if (p) {
      sp.set('lat', String(p.lat));
      sp.set('lng', String(p.lng));
      sp.set('loc', p.label);
      sp.set('km', String(DEFAULT_KM));
    }
    const s = sp.toString();
    navigate(s ? `${basePath}?${s}` : basePath);
  };

  /** Debounce'owane podpowiedzi miejscowości (geokoder). */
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

  /** Wybór miejsca z listy — zapamiętujemy punkt lokalnie (bez nawigacji). */
  const selectPlace = (r: GeocodeResult) => {
    setSuggestions([]);
    point.current = { lat: r.lat, lng: r.lng, label: r.label };
  };

  const clearLocation = () => {
    setSuggestions([]);
    point.current = null;
  };

  // Czyszczenie frazy obsługuje samo pole w HeroSearchBar — tu nie ma stanu URL do zdjęcia.
  const clearQuery = () => {};

  /** „Szukaj"/Enter: ustal punkt (wybrany z listy lub geokoduj wpisany tekst) i nawiguj. */
  const submit = async (qVal: string, locVal: string) => {
    const q = qVal.trim();
    const loc = locVal.trim();
    let p = point.current && point.current.label === loc ? point.current : null;
    if (!p && loc) {
      setResolving(true);
      try {
        const results = await geocodePublic(loc);
        if (!mounted.current) return;
        const best = results[0];
        if (!best) {
          notifications.show({ color: 'red', message: t('browse.hero.locationNotFound') });
          return;
        }
        p = { lat: best.lat, lng: best.lng, label: best.label };
      } catch {
        if (mounted.current) notifications.show({ color: 'red', message: t('browse.hero.geocodeFailed') });
        return;
      } finally {
        if (mounted.current) setResolving(false);
      }
    }
    go(q, p);
  };

  /** Punkt z przeglądarki (GPS) → od razu nawiguj do katalogu z okolicą. */
  const setFromGps = () => {
    if (!('geolocation' in navigator)) {
      notifications.show({ color: 'red', message: t('browse.hero.gpsFailed') });
      return;
    }
    setResolving(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!mounted.current) return;
        setResolving(false);
        go('', { lat: pos.coords.latitude, lng: pos.coords.longitude, label: t('browse.hero.myLocationLabel') });
      },
      () => {
        if (!mounted.current) return;
        setResolving(false);
        notifications.show({ color: 'red', message: t('browse.hero.gpsFailed') });
      },
    );
  };

  return { resolving, suggestions, suggLoading, suggest, selectPlace, clearLocation, clearQuery, submit, setFromGps };
};
