import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@mantine/core';
import {
  ArrowRight,
  CalendarCheck,
  Car,
  EyeOff,
  Flag,
  HandCoins,
  PhoneOff,
  QrCode,
  Search,
  ShieldCheck,
  ThumbsUp,
} from 'lucide-react';
import { LandingHero } from './components/LandingHero';
import { HeroCollage } from './components/HeroCollage';
import { LandingSearch } from './components/LandingSearch';
import { SectionHead } from './components/SectionHead';
import { StepCards, type StepItem } from './components/StepCards';
import { LiveOffers } from './components/LiveOffers';
import { FeatureCards, type FeatureItem } from './components/FeatureCards';
import { FaqSection, type FaqEntry } from './components/FaqSection';
import { CtaPanel } from './components/CtaPanel';
import { LandingImage } from './components/LandingImage';
import { PhotoCredits } from './components/PhotoCredits';
import { usePageMeta } from './hooks/usePageMeta';
import { useReveal } from './hooks/useReveal';
import { buildCatalogHref } from './logic/catalogLink';
import s from './landing.module.css';

const em = { em: <em /> };
const STEP_ICONS = [
  <Search key="s" size={22} />,
  <CalendarCheck key="c" size={22} />,
  <Car key="car" size={22} />,
  <QrCode key="q" size={22} />,
];
const TRUST_ICONS = [
  <ThumbsUp key="t" size={20} />,
  <ShieldCheck key="sh" size={20} />,
  <PhoneOff key="p" size={20} />,
  <HandCoins key="h" size={20} />,
  <EyeOff key="e" size={20} />,
  <Flag key="f" size={20} />,
];

/** /kupuj — landing dla kupujących. */
export const BuyersLanding = () => {
  const { t } = useTranslation();
  usePageMeta('/kupuj');
  const modesRef = useReveal<HTMLElement>();
  const pantryRef = useReveal<HTMLElement>();

  const steps = t('landing.buyers.steps.items', { returnObjects: true }) as readonly StepItem[];
  const trust = t('landing.buyers.trust.items', { returnObjects: true }) as readonly FeatureItem[];
  const faq = t('landing.buyers.faq.items', { returnObjects: true }) as readonly FaqEntry[];

  return (
    <>
      <LandingHero
        eyebrow={t('landing.buyers.hero.eyebrow')}
        title={<Trans i18nKey="landing.buyers.hero.titleHtml" components={em} />}
        sub={t('landing.buyers.hero.sub')}
        visual={
          <HeroCollage
            main={{ video: true, label: t('landing.buyers.hero.videoLabel') }}
            back={{ image: 'samozbior-pole', alt: t('landing.buyers.hero.backAlt') }}
            front={{ image: 'truskawki-dlonie', alt: t('landing.buyers.hero.frontAlt') }}
          />
        }
      >
        <LandingSearch source="buyers-hero" />
      </LandingHero>

      <StepCards
        head={<SectionHead eyebrow={t('landing.buyers.steps.eyebrow')} title={<Trans i18nKey="landing.buyers.steps.titleHtml" components={em} />} />}
        items={steps}
        icons={STEP_ICONS}
      />

      <section ref={modesRef} className={`${s.section} ${s.paths}`}>
        <div className={`${s.card} ${s.pathCard}`} data-reveal>
          <div className={s.pathPhoto}>
            <LandingImage image="samozbior-pole" alt={t('landing.buyers.modes.self.imageAlt')} />
          </div>
          <div className={s.pathBody}>
            <p className={s.eyebrow}>{t('landing.buyers.modes.self.eyebrow')}</p>
            <h2 className={s.h2}>
              <Trans i18nKey="landing.buyers.modes.self.titleHtml" components={em} />
            </h2>
            <p className={s.lead}>{t('landing.buyers.modes.self.text')}</p>
            <Button
              component={Link}
              to={buildCatalogHref({ selfHarvest: true })}
              radius="xl"
              color="forest.9"
              rightSection={<ArrowRight size={16} />}
            >
              {t('landing.buyers.modes.self.cta')}
            </Button>
          </div>
        </div>
        <div className={`${s.card} ${s.pathCard}`} data-reveal>
          <div className={s.pathPhoto}>
            <LandingImage image="skrzynki-w-sadzie" alt={t('landing.buyers.modes.ready.imageAlt')} />
          </div>
          <div className={s.pathBody}>
            <p className={s.eyebrow}>{t('landing.buyers.modes.ready.eyebrow')}</p>
            <h2 className={s.h2}>
              <Trans i18nKey="landing.buyers.modes.ready.titleHtml" components={em} />
            </h2>
            <p className={s.lead}>{t('landing.buyers.modes.ready.text')}</p>
            <Button component={Link} to="/" radius="xl" color="forest.9" rightSection={<ArrowRight size={16} />}>
              {t('landing.buyers.modes.ready.cta')}
            </Button>
          </div>
        </div>
      </section>

      <LiveOffers
        head={<SectionHead eyebrow={t('landing.buyers.live.eyebrow')} title={<Trans i18nKey="landing.buyers.live.titleHtml" components={em} />} />}
      />

      <section ref={pantryRef} className={s.section}>
        <SectionHead eyebrow={t('landing.buyers.pantry.eyebrow')} title={<Trans i18nKey="landing.buyers.pantry.titleHtml" components={em} />} />
        <div className={s.pairs}>
          <div className={s.pair} data-reveal>
            <div className={s.pairPhoto}>
              <LandingImage image="ziemniaki" alt={t('landing.buyers.pantry.stock.imageAlt')} sizes="(max-width: 1000px) 50vw, 25vw" />
            </div>
            <div className={s.pairText}>
              <h3 className={s.h2}>{t('landing.buyers.pantry.stock.title')}</h3>
              <p className={s.lead}>{t('landing.buyers.pantry.stock.text')}</p>
            </div>
          </div>
          <div className={s.pair} data-reveal>
            <div className={s.pairPhoto}>
              <LandingImage image="przetwory" alt={t('landing.buyers.pantry.gift.imageAlt')} sizes="(max-width: 1000px) 50vw, 25vw" />
            </div>
            <div className={s.pairText}>
              <h3 className={s.h2}>{t('landing.buyers.pantry.gift.title')}</h3>
              <p className={s.lead}>{t('landing.buyers.pantry.gift.text')}</p>
            </div>
          </div>
        </div>
      </section>

      <FeatureCards
        head={<SectionHead eyebrow={t('landing.buyers.trust.eyebrow')} title={<Trans i18nKey="landing.buyers.trust.titleHtml" components={em} />} />}
        items={trust}
        icons={TRUST_ICONS}
      />

      <FaqSection
        head={<SectionHead eyebrow={t('landing.buyers.faq.eyebrow')} title={<Trans i18nKey="landing.buyers.faq.titleHtml" components={em} />} />}
        items={faq}
        name="faq-buyers"
      />

      <CtaPanel
        eyebrow={t('landing.home.cta.eyebrow')}
        title={<Trans i18nKey="landing.home.cta.titleHtml" components={em} />}
        text={t('landing.home.cta.text')}
      >
        <LandingSearch source="buyers-cta" tone="dark" />
      </CtaPanel>

      <PhotoCredits video images={['samozbior-pole', 'truskawki-dlonie', 'skrzynki-w-sadzie', 'ziemniaki', 'przetwory']} />
    </>
  );
};
