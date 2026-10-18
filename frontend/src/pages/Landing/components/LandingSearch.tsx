import { useTranslation } from 'react-i18next';
import { MapPin } from 'lucide-react';
import { HeroSearchBar } from '../../Offers/HeroSearchBar';
import { useLandingSearch } from '../hooks/useLandingSearch';
import offers from '../../Offers/OffersPage.module.css';
import s from '../landing.module.css';

/**
 * Ta sama wyszukiwarka co na stronie głównej (pigułka: fraza + miejscowość z podpowiedziami,
 * „Użyj mojej lokalizacji”) — tylko że przenosi do katalogu z filtrami.
 */
export const LandingSearch = ({ source, tone = 'light' }: { source: string; tone?: 'light' | 'dark' }) => {
  const { t } = useTranslation();
  const search = useLandingSearch(source);

  return (
    <div>
      <HeroSearchBar
        initialQ=""
        initialLoc=""
        resolving={search.resolving}
        suggestions={search.suggestions}
        suggLoading={search.suggLoading}
        onSubmit={(q, loc) => void search.onSubmit(q, loc)}
        onLocInput={search.onLocInput}
        onSelectPlace={search.onSelectPlace}
        onClearQuery={() => undefined}
        onClearLocation={() => undefined}
        searchPlaceholder={t('landing.common.searchPlaceholder')}
      />
      <div className={tone === 'dark' ? `${offers.heroMeta} ${s.metaOnDark}` : offers.heroMeta}>
        <button type="button" className={offers.gpsBtn} onClick={search.locateMe}>
          <MapPin size={14} /> {t('browse.hero.useMyLocation')}
        </button>
        <p className={offers.searchHint}>{t('browse.hero.locationHint')}</p>
      </div>
    </div>
  );
};
