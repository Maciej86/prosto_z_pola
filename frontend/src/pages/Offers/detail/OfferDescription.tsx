import { useTranslation } from 'react-i18next';
import { DescriptionSection } from '../../../components/DescriptionSection/DescriptionSection';
import { formatQuantity, packageContents } from '../../../core/format/units';
import classes from './OfferDetail.module.css';
import type { PublicOfferDetail } from '../../../types/models';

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

  return (
    <DescriptionSection
      label={t('offer.sections.about')}
      html={offer.description}
      extra={
        facts.length > 0 ? (
          <ul className={classes.facts}>
            {facts.map((f) => (
              <li key={f.label}>
                <span>{f.label}</span>
                <strong>{f.value}</strong>
              </li>
            ))}
          </ul>
        ) : null
      }
    />
  );
};
