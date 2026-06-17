import { useTranslation } from 'react-i18next';
import { Card, Stack, Text } from '@mantine/core';
import { formatQuantity, packageContents } from '../../../core/format/units';
import classes from './OfferDetail.module.css';
import type { PublicOfferDetail } from '../../../types/models';

const nz = (s: string | null): boolean => !!s && s.replace(/<[^>]*>/g, '').trim().length > 0;

/** Opis oferty + lista faktów z dostępnych pól. Cała sekcja znika, gdy nie ma czego pokazać. */
export const OfferDescription = ({ offer }: { offer: PublicOfferDetail }) => {
  const { t } = useTranslation();

  const facts = [
    offer.minPurchase != null && {
      label: t('offer.facts.minPurchase'),
      // Odmiana przez liczebnik: „1 opakowanie", „10 opakowań", „10 kilogramów"…
      value: formatQuantity(offer.minPurchase, offer.unitForms, offer.unitName),
    },
    offer.quantityAvailable != null && {
      label: t('offer.facts.available'),
      value: formatQuantity(offer.quantityAvailable, offer.unitForms, offer.unitName),
    },
    offer.packageAmount != null && {
      label: t('offer.facts.package'),
      // Zawartość opakowania liczona właściwą jednostką (kg/szt.), nie nazwą „za opakowanie".
      value:
        packageContents(offer.packageAmount, offer.packageUnit, (u) =>
          t(`units.packageShort.${u}`),
        ) ?? `${offer.packageAmount} ${offer.unitName}`,
    },
  ].filter(Boolean) as { label: string; value: string }[];

  if (!nz(offer.description) && facts.length === 0) return null;

  return (
    <Card radius={28} padding="lg" className={classes.sectionCard}>
      <Stack gap="sm">
        <Text component="h3" className={classes.sectionLabel}>
          {t('offer.sections.about')}
        </Text>
        {nz(offer.description) && (
          <Text
            className={classes.descText}
            dangerouslySetInnerHTML={{ __html: offer.description as string }}
          />
        )}
        {facts.length > 0 && (
          <ul className={classes.facts}>
            {facts.map((f) => (
              <li key={f.label}>
                <span>{f.label}</span>
                <strong>{f.value}</strong>
              </li>
            ))}
          </ul>
        )}
      </Stack>
    </Card>
  );
};
