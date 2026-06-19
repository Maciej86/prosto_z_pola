import { useTranslation } from 'react-i18next';
import { Avatar, Button, Card, Flex, Group, Stack, Text } from '@mantine/core';
import { assetUrl, thumbUrlOf } from '../../api/uploads';
import { ThumbsScore } from '../../pages/Account/shared/ThumbsScore';
import classes from './SellerCard.module.css';
import type { OfferSeller } from '../../types/models';

/**
 * Wspólny boks rolnika: avatar, gospodarstwo, reputacja (kciuki), aktywne oferty + akcje.
 * Używany na stronie oferty (sprzedawca) i wydarzenia (organizator) — identyczny wygląd i akcje.
 */
export const SellerCard = ({
  seller,
  onViewProfile,
  onMessage,
}: {
  seller: OfferSeller;
  onViewProfile: () => void;
  onMessage: () => void;
}) => {
  const { t } = useTranslation();

  return (
    <Card radius={28} padding={40} className={classes.sellerCard}>
      {/* Na małych ekranach (poniżej `sm`) układ pionowy — przyciski schodzą pod info. */}
      <Flex
        direction={{ base: 'column', sm: 'row' }}
        align={{ base: 'stretch', sm: 'center' }}
        justify="space-between"
        gap="lg"
      >
        <Group align="center" wrap="nowrap" gap="xl">
          <Avatar
            src={seller.avatarUrl ? assetUrl(thumbUrlOf(seller.avatarUrl)) : null}
            size={88}
            radius="50%"
            className={classes.sellerAvatar}
          >
            🧑‍🌾
          </Avatar>
          <Stack gap={4}>
            <Text c="#E0A219" fz="0.85rem" tt="uppercase" fw={700}>
              {t('offer.seller.verified')}
            </Text>
            <Text fw={700} fz="1.7rem" ff="'Fraunces', serif" c="#FBF8F0">
              {seller.displayName}
            </Text>
            {seller.farmName && (
              <Text c="rgba(251,248,240,0.72)" fz="sm">
                {seller.farmName}
              </Text>
            )}
            <Group gap="lg" mt={4}>
              <div className={classes.sellerThumbs}>
                <ThumbsScore up={seller.thumbsUp} down={seller.thumbsDown} />
              </div>
              <Text c="rgba(251,248,240,0.72)" fz="sm">
                {t('offer.seller.activeOffers', { count: seller.activeOffers })}
              </Text>
            </Group>
          </Stack>
        </Group>
        <Stack gap="xs" style={{ flexShrink: 0 }}>
          <Button
            onClick={onMessage}
            styles={{ root: { backgroundColor: 'var(--mantine-color-honey-6)', color: '#21402C' } }}
          >
            {t('offer.seller.message')}
          </Button>
          <Button
            variant="outline"
            color="#FBF8F0"
            onClick={onViewProfile}
            styles={{ root: { borderColor: 'rgba(251,248,240,0.3)' } }}
          >
            {t('offer.seller.viewProfile')}
          </Button>
        </Stack>
      </Flex>
    </Card>
  );
};
