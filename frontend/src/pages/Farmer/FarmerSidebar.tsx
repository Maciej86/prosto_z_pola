import { useTranslation } from 'react-i18next';
import { Avatar, Button, Card, Stack } from '@mantine/core';
import { MapPin, MessageSquareText, Warehouse } from 'lucide-react';
import { assetUrl, thumbUrlOf } from '../../api/uploads';
import { ThumbsScore } from '../Account/shared/ThumbsScore';
import { reputationPercent } from '../Offers/detail/reputation';
import classes from './FarmerSidebar.module.css';
import type { PublicFarmer } from '../../types/models';

/** Panel boczny strony gospodarstwa (w miejscu filtrów): tożsamość, reputacja (łapki ↑/↓),
 *  adres, bio + akcje. Widok-only; dane z PublicFarmer. */
export const FarmerSidebar = ({
  farmer,
  onMessage,
  onReadReviews,
}: {
  farmer: PublicFarmer;
  onMessage: () => void;
  onReadReviews: () => void;
}) => {
  const { t } = useTranslation();
  const reviews = farmer.thumbsUp + farmer.thumbsDown;
  const percent = reputationPercent(farmer.thumbsUp, farmer.thumbsDown);
  const avatarSrc = farmer.avatarUrl ? assetUrl(thumbUrlOf(farmer.avatarUrl)) : null;

  return (
    <Card radius={24} padding="lg" className={classes.panel}>
      <Stack gap="md">
        <Stack gap={6} align="center">
          <Avatar src={avatarSrc} size={84} radius="50%">🧑‍🌾</Avatar>
          <h2 className={classes.name}>{farmer.displayName}</h2>
          {farmer.farmName && <p className={classes.farm}>{farmer.farmName}</p>}
        </Stack>

        {percent === null ? (
          <p className={classes.noReviews}>{t('offer.seller.noReviews')}</p>
        ) : (
          <Stack gap={8} align="center">
            <ThumbsScore up={farmer.thumbsUp} down={farmer.thumbsDown} size={18} />
            <span className={classes.repCaption}>
              {percent}% · {t('offer.seller.reviews', { count: reviews })}
            </span>
            <Button
              variant="light"
              color="forest"
              radius="md"
              size="xs"
              leftSection={<MessageSquareText size={15} />}
              onClick={onReadReviews}
            >
              {t('offer.seller.readReviews')}
            </Button>
          </Stack>
        )}

        <span className={classes.offersChip}>
          📦 {t('offer.seller.activeOffers', { count: farmer.activeOffers })}
        </span>

        {farmer.locAddress && (
          <div className={classes.divided}>
            <span className={classes.label}><MapPin size={14} color="#e0a219" /> {t('offer.seller.address')}</span>
            <p className={classes.addressText}>{farmer.locAddress}</p>
          </div>
        )}

        {farmer.bio && (
          <div className={classes.divided}>
            <span className={classes.label}><Warehouse size={14} color="#e0a219" /> {t('offer.seller.farm')}</span>
            <div className={classes.bioText} dangerouslySetInnerHTML={{ __html: farmer.bio }} />
          </div>
        )}

        <Button
          fullWidth
          radius="xl"
          styles={{ root: { backgroundColor: 'var(--mantine-color-honey-6)', color: '#21402C' } }}
          onClick={onMessage}
        >
          {t('farmer.message')}
        </Button>
      </Stack>
    </Card>
  );
};
