import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@mantine/core';
import { ArrowRight } from 'lucide-react';
import { OfferCard } from '../../../components/OfferCard';
import { useLiveOffers } from '../hooks/useLiveOffers';
import { useReveal } from '../hooks/useReveal';
import offers from '../../Offers/OffersPage.module.css';
import s from '../landing.module.css';

/**
 * Prawdziwe oferty z API w TEJ SAMEJ karcie i siatce co katalog. Poniżej progu —
 * uczciwy tekst o starcie (bez wymyślonych liczb). „Zarezerwuj” prowadzi do strony oferty.
 */
export const LiveOffers = ({ head }: { head: ReactNode }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { offers: items, loaded, enough } = useLiveOffers(3, 3);
  const ref = useReveal<HTMLElement>();

  return (
    <section ref={ref} className={s.section}>
      {head}
      {loaded && enough ? (
        <div className={offers.cards}>
          {items.map((offer) => (
            <OfferCard
              key={offer.id}
              favType="offer"
              favId={offer.id}
              to={`/oferta/${offer.id}`}
              onReserve={() => navigate(`/oferta/${offer.id}`)}
              data={{
                title: offer.title,
                categoryIcon: offer.categoryIcon,
                categoryName: offer.categoryName,
                unitName: offer.unitName,
                packageUnit: offer.packageUnit,
                packageAmount: offer.packageAmount,
                pickupCrate: offer.pickupCrate,
                priceCrate: offer.priceCrate,
                pickupSelfHarvest: offer.pickupSelfHarvest,
                priceSelfHarvest: offer.priceSelfHarvest,
                farmName: offer.farmName,
                photos: offer.photos,
                description: offer.description,
              }}
            />
          ))}
        </div>
      ) : (
        <p className={`${s.card} ${s.lead}`} style={{ maxWidth: 'none' }} data-reveal>
          {t('landing.buyers.live.empty')}
        </p>
      )}
      <Button
        component={Link}
        to="/"
        mt="lg"
        radius="xl"
        variant="default"
        rightSection={<ArrowRight size={16} />}
      >
        {t('landing.buyers.live.all')}
      </Button>
    </section>
  );
};
