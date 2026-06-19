import { useTranslation } from 'react-i18next';
import { Button, Text } from '@mantine/core';
import { Navigation } from 'lucide-react';
import { LocationMap } from '../LocationMap';
import { SectionCard } from '../SectionCard/SectionCard';
import classes from './LocationSection.module.css';

/**
 * Uniwersalny boks „Gdzie": mapa (gdy są współrzędne) + adres + dojazd + link nawigacji.
 * Znika, gdy brak punktu i adresu. Wspólny dla oferty (odbiór) i wydarzenia (lokalizacja).
 */
export const LocationSection = ({
  lat,
  lng,
  address,
  directions,
  label,
}: {
  lat: number | null;
  lng: number | null;
  address: string | null;
  directions: string | null;
  /** Nagłówek boksu; domyślnie „Gdzie". Oferta nadpisuje na „Gdzie odebrać". */
  label?: string;
}) => {
  const { t } = useTranslation();
  const hasPoint = lat != null && lng != null;
  if (!hasPoint && !address) return null;

  return (
    <SectionCard label={label ?? t('location.where')}>
      {hasPoint && (
        <div className={classes.mapBox}>
          <LocationMap lat={lat as number} lng={lng as number} />
        </div>
      )}
      {address && (
        <Text>
          <Text span fw={600}>
            {address}
          </Text>
          {directions && (
            <>
              <br />
              <Text span c="dimmed" fz="sm">
                {directions}
              </Text>
            </>
          )}
        </Text>
      )}
      {hasPoint && (
        <Button
          component="a"
          href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
          target="_blank"
          rel="noreferrer"
          variant="light"
          color="forest"
          leftSection={<Navigation size={16} />}
        >
          {t('location.route')}
        </Button>
      )}
    </SectionCard>
  );
};
