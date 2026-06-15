import { useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../../../api/client';
import { getLocation, updateLocation, geocode, type GeocodeResult, type LocationData } from '../../../api/location';
import { useTk } from '../../../core/i18n/useTk';

type LatLng = { lat: number; lng: number };

export const useLocation = () => {
  const { tk } = useTk();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingDirections, setSavingDirections] = useState(false);
  const [searching, setSearching] = useState(false);
  const [pin, setPin] = useState<LatLng | null>(null);
  const [recenterTo, setRecenterTo] = useState<LatLng | null>(null);
  const [address, setAddress] = useState('');
  const [directions, setDirections] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  // Snapshot tego, co JEST zapisane w bazie (do okienka nad mapą) — niezależny od
  // pinezki, którą rolnik właśnie przesuwa. Aktualizowany po udanym zapisie.
  const [saved, setSaved] = useState<LocationData | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getLocation();
        if (cancelled) return;
        if (data.lat !== null && data.lng !== null) {
          setPin({ lat: data.lat, lng: data.lng });
          setSaved(data);
        }
        setAddress(data.address ?? '');
        setDirections(data.directions ?? '');
        setQuery(data.address ?? '');
      } catch (e) {
        if (!cancelled)
          notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const search = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setResults([]);
    try {
      setResults(await geocode(query.trim()));
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.location.geocodeFailed') });
    } finally {
      setSearching(false);
    }
  };

  const pickResult = (r: GeocodeResult) => {
    setPin({ lat: r.lat, lng: r.lng });
    setRecenterTo({ lat: r.lat, lng: r.lng });
    setAddress(r.label);
    setResults([]);
  };

  const setPinAt = (v: LatLng) => {
    setPin(v);
    setRecenterTo(null);
  };

  const save = async () => {
    setSaving(true);
    const payload: LocationData = {
      lat: pin?.lat ?? null,
      lng: pin?.lng ?? null,
      address: address.trim() || null,
      directions: directions.trim() || null,
    };
    try {
      await updateLocation(payload);
      setSaved(payload.lat !== null && payload.lng !== null ? payload : null);
      notifications.show({ color: 'green', message: tk('api.location.saved') });
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setSaving(false);
    }
  };

  // Szybki zapis SAMEGO opisu dojazdu z karty „Zapisana lokalizacja" — bez ruszania
  // pinezki: zachowuje zapisane współrzędne i adres, podmienia tylko directions.
  const saveDirections = async () => {
    if (!saved) return;
    setSavingDirections(true);
    const payload: LocationData = {
      lat: saved.lat,
      lng: saved.lng,
      address: saved.address,
      directions: directions.trim() || null,
    };
    try {
      await updateLocation(payload);
      setSaved(payload);
      notifications.show({ color: 'green', message: tk('api.location.saved') });
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setSavingDirections(false);
    }
  };

  return {
    loading,
    saving,
    savingDirections,
    searching,
    pin,
    saved,
    recenterTo,
    address,
    directions,
    query,
    results,
    setAddress,
    setDirections,
    setQuery,
    search,
    pickResult,
    setPinAt,
    save,
    saveDirections,
  };
};
