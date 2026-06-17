import { useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { getPublicOffer } from '../../api/offers';
import { ApiError } from '../../api/client';
import type { PublicOfferDetail } from '../../types/models';

// Logika strony oferty: pobranie szczegółów; 404 → notFound (własny ekran), inny błąd → toast.
export const useOffer = (id: number) => {
  const { t } = useTranslation();
  const [offer, setOffer] = useState<PublicOfferDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setNotFound(false);
      // Niepoprawny :id (np. /oferta/abc → NaN) → „nie znaleziono", bez requestu.
      if (!Number.isInteger(id)) {
        setOffer(null);
        setNotFound(true);
        setLoading(false);
        return;
      }
      try {
        const data = await getPublicOffer(id);
        if (!cancelled) setOffer(data);
      } catch (e) {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 404) setNotFound(true);
        else
          notifications.show({
            color: 'red',
            message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
          });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, t]);

  return { offer, loading, notFound };
};
