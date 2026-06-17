import { useTranslation } from 'react-i18next';
import { Stack, Text } from '@mantine/core';
import { ICON_CRATE, ICON_SELF } from '../../../components/pickupIcons';
import { packageContents } from '../../../core/format/units';
import classes from './OfferDetail.module.css';
import type { PublicOfferDetail } from '../../../types/models';

const fmt = (v: number | null): string | null =>
  v == null || v <= 0 ? null : v.toFixed(2).replace('.', ',');

/**
 * Cennik: każdy dostępny wariant odbioru z ceną → osobny boks (ciemna zieleń, duża cena),
 * z ikoną i opisem („Gotowe do odbioru" / „Zbiór samodzielny"). Dwie ceny → dwa boksy,
 * jedna → jeden. Brak jakiejkolwiek ceny → „cena u rolnika".
 */
export const OfferPricing = ({ offer }: { offer: PublicOfferDetail }) => {
  const { t } = useTranslation();
  const crate = offer.pickupCrate ? fmt(offer.priceCrate) : null;
  const self = offer.pickupSelfHarvest ? fmt(offer.priceSelfHarvest) : null;

  // Gdy jednostka = opakowanie, dopisujemy jego zawartość: „za opakowanie (0,9 kg)".
  const pkg = packageContents(offer.packageAmount, offer.packageUnit, (u) =>
    t(`units.packageShort.${u}`),
  );

  const boxes = [
    crate && { icon: ICON_CRATE, label: t('browse.filters.pickup.crate'), value: crate },
    self && { icon: ICON_SELF, label: t('browse.filters.pickup.selfHarvest'), value: self },
  ].filter(Boolean) as { icon: string; label: string; value: string }[];

  if (boxes.length === 0) {
    return <Text c="dimmed">{t('browse.card.noPrice')}</Text>;
  }

  return (
    <Stack gap="sm">
      {boxes.map((b) => (
        <div key={b.label} className={classes.priceBox}>
          <div className={classes.priceBoxLabel}>
            <span>{b.icon}</span> {b.label}
          </div>
          <div>
            <span className={classes.priceBoxValue}>{b.value} zł</span>
            <span className={classes.priceBoxUnit}>
              {' '}
              {offer.unitName}
              {pkg && ` (${pkg})`}
            </span>
          </div>
        </div>
      ))}
    </Stack>
  );
};
