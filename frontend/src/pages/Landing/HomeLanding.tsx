import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@mantine/core';
import { ArrowRight, CalendarCheck, QrCode, Search } from 'lucide-react';
import { LandingHero } from './components/LandingHero';
import { HeroCollage } from './components/HeroCollage';
import { LandingSearch } from './components/LandingSearch';
import { SectionHead } from './components/SectionHead';
import { StepCards, type StepItem } from './components/StepCards';
import { SeasonShowcase } from './components/SeasonShowcase';
import { PhotoBento, type BentoItem } from './components/PhotoBento';
import { StatsPanel, type SourceLink, type StatItem } from './components/StatsPanel';
import { FaqSection, type FaqEntry } from './components/FaqSection';
import { CtaPanel } from './components/CtaPanel';
import { LandingImage } from './components/LandingImage';
import { PhotoCredits } from './components/PhotoCredits';
import { usePageMeta } from './hooks/usePageMeta';
import { useReveal } from './hooks/useReveal';
import type { LandingImageKey } from './logic/images';
import s from './landing.module.css';

const em = { em: <em /> };
const STEP_ICONS = [<Search key="s" size={22} />, <CalendarCheck key="c" size={22} />, <QrCode key="q" size={22} />];

// Zdjęcie i układ kafla dla kolejnych grup w „Kto sprzedaje” (teksty w i18n).
// 4 kolumny × 2 rzędy: szeroki + 1 + wysoki | 1 + 1 + 1 (+ wysoki) — bez osieroconych kafli.
const WHO_TILES: { image: LandingImageKey; span?: BentoItem['span'] }[] = [
  { image: 'jablon', span: 'wide' },
  { image: 'sad-kwitnie' },
  { image: 'miod-sloik', span: 'tall' },
  { image: 'serownia' },
  { image: 'przetwory' },
  { image: 'zbiory-ogrodek' },
];

interface WhoItem {
  name: string;
  detail: string;
  dla: string;
}

/** /o-nas („Jak to działa”) — landing zbiorczy: kupujący + sprzedający. */
export const HomeLanding = () => {
  const { t } = useTranslation();
  usePageMeta('/o-nas');
  const pathsRef = useReveal<HTMLElement>();

  const steps = t('landing.home.how.steps', { returnObjects: true }) as readonly StepItem[];
  const who = t('landing.home.who.items', { returnObjects: true }) as readonly WhoItem[];
  const stats = t('landing.home.facts.items', { returnObjects: true }) as readonly StatItem[];
  const sources = t('landing.home.facts.sources', { returnObjects: true }) as readonly SourceLink[];
  const faq = t('landing.home.faq.items', { returnObjects: true }) as readonly FaqEntry[];

  return (
    <>
      <LandingHero
        eyebrow={t('landing.home.hero.eyebrow')}
        title={<Trans i18nKey="landing.home.hero.titleHtml" components={em} />}
        sub={t('landing.home.hero.sub')}
        visual={
          <HeroCollage
            main={{ video: true, label: t('landing.home.hero.videoLabel') }}
            back={{ image: 'jablon', alt: t('landing.home.hero.backAlt') }}
            front={{ image: 'miod-sloik', alt: t('landing.home.hero.frontAlt') }}
          />
        }
      >
        <LandingSearch source="home-hero" />
      </LandingHero>

      <StepCards
        head={<SectionHead eyebrow={t('landing.home.how.eyebrow')} title={<Trans i18nKey="landing.home.how.titleHtml" components={em} />} />}
        items={steps}
        icons={STEP_ICONS}
      />

      <SeasonShowcase />

      <section ref={pathsRef} className={`${s.section} ${s.paths}`}>
        <div className={`${s.card} ${s.pathCard}`} data-reveal>
          <div className={s.pathPhoto}>
            <LandingImage image="truskawki-dlonie" alt={t('landing.home.paths.buy.imageAlt')} />
          </div>
          <div className={s.pathBody}>
            <p className={s.eyebrow}>{t('landing.home.paths.buy.eyebrow')}</p>
            <h2 className={s.h2}>
              <Trans i18nKey="landing.home.paths.buy.titleHtml" components={em} />
            </h2>
            <p className={s.lead}>{t('landing.home.paths.buy.text')}</p>
            <Button component={Link} to="/kupuj" radius="xl" color="forest.9" rightSection={<ArrowRight size={16} />}>
              {t('landing.home.paths.buy.cta')}
            </Button>
          </div>
        </div>
        <div className={`${s.forest} ${s.pathCard}`} data-reveal>
          <div className={s.pathPhoto}>
            <LandingImage image="skrzynki-w-sadzie" alt={t('landing.home.paths.sell.imageAlt')} />
          </div>
          <div className={s.pathBody}>
            <p className={s.eyebrow}>{t('landing.home.paths.sell.eyebrow')}</p>
            <h2 className={s.h2}>
              <Trans i18nKey="landing.home.paths.sell.titleHtml" components={em} />
            </h2>
            <p className={s.lead}>{t('landing.home.paths.sell.text')}</p>
            <Button component={Link} to="/sprzedawaj" radius="xl" color="tomato.7" rightSection={<ArrowRight size={16} />}>
              {t('landing.home.paths.sell.cta')}
            </Button>
          </div>
        </div>
      </section>

      <PhotoBento
        head={<SectionHead eyebrow={t('landing.home.who.eyebrow')} title={<Trans i18nKey="landing.home.who.titleHtml" components={em} />} />}
        items={who.map((w, i) => ({
          name: w.name,
          detail: w.detail,
          href: `/sprzedawaj?dla=${w.dla}`,
          image: WHO_TILES[i]?.image ?? 'jablon',
          span: WHO_TILES[i]?.span,
        }))}
      />

      <StatsPanel
        eyebrow={t('landing.home.facts.eyebrow')}
        title={<Trans i18nKey="landing.home.facts.titleHtml" components={em} />}
        items={stats}
        sources={sources}
        sourcesLabel={t('landing.common.sources')}
      />

      <FaqSection
        head={<SectionHead eyebrow={t('landing.home.faq.eyebrow')} title={<Trans i18nKey="landing.home.faq.titleHtml" components={em} />} />}
        items={faq}
        name="faq-home"
      />

      <CtaPanel
        eyebrow={t('landing.home.cta.eyebrow')}
        title={<Trans i18nKey="landing.home.cta.titleHtml" components={em} />}
        text={t('landing.home.cta.text')}
      >
        <LandingSearch source="home-cta" tone="dark" />
      </CtaPanel>

      <PhotoCredits
        video
        images={['jablon', 'miod-sloik', 'truskawki-dlonie', 'skrzynki-w-sadzie', 'sad-kwitnie', 'serownia', 'przetwory', 'zbiory-ogrodek', 'maliny', 'ziemniaki', 'dynie-pole']}
      />
    </>
  );
};
