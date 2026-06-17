import { useTranslation } from 'react-i18next';
import { Button, Card, Stack, Text } from '@mantine/core';
import { Navigation } from 'lucide-react';
import { LocationMap } from '../../../components/LocationMap';
import classes from './OfferDetail.module.css';
import type { PublicOfferDetail } from '../../../types/models';

/** „Gdzie odebrać": mapa (gdy są współrzędne) + adres odbioru + link nawigacji. */
export const OfferLocation = ({ offer }: { offer: PublicOfferDetail }) => {
  const { t } = useTranslation();
  const hasPoint = offer.lat != null && offer.lng != null;

  if (!hasPoint && !offer.address) return null;

  return (
    <Card radius={28} padding="lg" className={classes.sectionCard}>
      <Stack gap="sm">
        <Text component="h3" className={classes.sectionLabel}>
          {t('offer.sections.where')}
        </Text>
        {hasPoint && (
          <div className={classes.mapBox}>
            <LocationMap lat={offer.lat as number} lng={offer.lng as number} />
          </div>
        )}
        {offer.address && (
          <Text>
            <Text span fw={600}>
              {offer.address}
            </Text>
            {offer.directions && (
              <>
                <br />
                <Text span c="dimmed" fz="sm">
                  {offer.directions}
                </Text>
              </>
            )}
          </Text>
        )}
        {hasPoint && (
          <Button
            component="a"
            href={`https://www.google.com/maps/dir/?api=1&destination=${offer.lat},${offer.lng}`}
            target="_blank"
            rel="noreferrer"
            variant="light"
            color="forest"
            leftSection={<Navigation size={16} />}
          >
            {t('offer.route')}
          </Button>
        )}
      </Stack>
    </Card>
  );
};
