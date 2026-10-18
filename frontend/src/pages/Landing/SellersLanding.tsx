import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Button, Group, TextInput } from '@mantine/core';
import {
  ArrowRight,
  CalendarCheck,
  Clock,
  HandCoins,
  MapPin,
  PhoneOff,
  Percent,
  QrCode,
  Sprout,
  Tag,
} from 'lucide-react';
import { LandingHero } from './components/LandingHero';
import { HeroCollage } from './components/HeroCollage';
import { SectionHead } from './components/SectionHead';
import { YieldCalculator } from './components/YieldCalculator';
import { StepCards, type StepItem } from './components/StepCards';
import { FeatureCards, type FeatureItem } from './components/FeatureCards';
import { Disclosures, FaqSection, type FaqEntry } from './components/FaqSection';
import { CtaPanel } from './components/CtaPanel';
import { LandingImage } from './components/LandingImage';
import { PhotoCredits } from './components/PhotoCredits';
import type { SourceLink } from './components/StatsPanel';
import { usePageMeta } from './hooks/usePageMeta';
import { useSellerSegment } from './hooks/useSellerSegment';
import { useHelpMail } from './hooks/useHelpMail';
import { useReveal } from './hooks/useReveal';
import type { SellerSegment } from './logic/segment';
import type { LandingImageKey } from './logic/images';
import { track } from '../../core/analytics/track';
import s from './landing.module.css';

const em = { em: <em /> };

// Zdjęcia kolażu w hero dla każdej grupy (główne, tylne, przednie).
const COLLAGE: Record<SellerSegment, [LandingImageKey, LandingImageKey, LandingImageKey]> = {
  gospodarstwo: ['skrzynki-w-sadzie', 'jablon', 'ziemniaki'],
  wytworca: ['przetwory', 'miod-sloik', 'serownia'],
  ogrodek: ['zbiory-ogrodek', 'pomidory', 'jablka-w-koszu'],
};

const WHO_IMAGE: Record<SellerSegment, LandingImageKey> = {
  gospodarstwo: 'jablon',
  wytworca: 'miod-sloik',
  ogrodek: 'zbiory-ogrodek',
};

const STEP_ICONS = [<Sprout key="s" size={22} />, <CalendarCheck key="c" size={22} />, <QrCode key="q" size={22} />];
const GAIN_ICONS = [
  <Tag key="t" size={20} />,
  <Percent key="p" size={20} />,
  <HandCoins key="h" size={20} />,
  <PhoneOff key="ph" size={20} />,
  <MapPin key="m" size={20} />,
  <Clock key="c" size={20} />,
];

/** /sprzedawaj — landing dla sprzedających: gospodarstwa, wytwórcy, ogródki (`?dla=`). */
export const SellersLanding = () => {
  const { t } = useTranslation();
  usePageMeta('/sprzedawaj');
  const { segment, segments, setSegment, chooseAndScroll, registerHref } = useSellerSegment();
  const help = useHelpMail();
  const whoRef = useReveal<HTMLElement>();
  const legalRef = useReveal<HTMLElement>();

  const steps = t('landing.sellers.how.steps', { returnObjects: true }) as readonly StepItem[];
  const gains = t('landing.sellers.gains.items', { returnObjects: true }) as readonly FeatureItem[];
  const faq = t('landing.sellers.faq.items', { returnObjects: true }) as readonly FaqEntry[];
  const [main, back, front] = COLLAGE[segment];
  const seg = `landing.sellers.segments.${segment}` as const;

  return (
    <>
      <LandingHero
        above={
          <Group gap="xs" mb="sm" role="group" aria-label={t('landing.sellers.switchLabel')}>
            {segments.map((value) => (
              <Button
                key={value}
                radius="xl"
                size="sm"
                color="forest.9"
                variant={value === segment ? 'filled' : 'default'}
                aria-pressed={value === segment}
                onClick={() => setSegment(value)}
              >
                {t(`landing.sellers.segments.${value}.label`)}
              </Button>
            ))}
          </Group>
        }
        eyebrow={t(`${seg}.eyebrow`)}
        title={<Trans i18nKey={`${seg}.titleHtml`} components={em} />}
        sub={t(`${seg}.sub`)}
        visual={
          <HeroCollage
            main={{ image: main, alt: t(`${seg}.mainAlt`) }}
            back={{ image: back, alt: t(`${seg}.backAlt`) }}
            front={{ image: front, alt: t(`${seg}.frontAlt`) }}
          />
        }
      >
        <Group gap="sm">
          <Button
            component={Link}
            to={registerHref}
            size="md"
            radius="xl"
            color="tomato.7"
            rightSection={<ArrowRight size={16} />}
            onClick={() => track('lp_cta_click', { page: 'sellers', section: 'hero', segment })}
          >
            {t('landing.sellers.cta')}
          </Button>
          <Button component="a" href="#pomoc" size="md" radius="xl" variant="default">
            {t('landing.sellers.help')}
          </Button>
        </Group>
      </LandingHero>

      <YieldCalculator />

      <StepCards
        head={<SectionHead eyebrow={t('landing.sellers.how.eyebrow')} title={<Trans i18nKey="landing.sellers.how.titleHtml" components={em} />} />}
        items={steps}
        icons={STEP_ICONS}
      />

      <FeatureCards
        head={<SectionHead eyebrow={t('landing.sellers.gains.eyebrow')} title={<Trans i18nKey="landing.sellers.gains.titleHtml" components={em} />} />}
        items={gains}
        icons={GAIN_ICONS}
      />

      <section ref={whoRef} className={s.section}>
        <SectionHead eyebrow={t('landing.sellers.who.eyebrow')} title={<Trans i18nKey="landing.sellers.who.titleHtml" components={em} />} />
        <div className={s.who}>
          {segments.map((value) => {
            const active = value === segment;
            return (
              <div key={value} className={active ? s.whoCardActive : s.whoCard} data-reveal>
                <div className={s.whoPhoto}>
                  <LandingImage image={WHO_IMAGE[value]} alt="" sizes="(max-width: 1000px) 50vw, 33vw" />
                </div>
                <h3 className={s.h2} style={{ fontSize: '1.4rem' }}>
                  {t(`landing.sellers.who.${value}.title`)}
                </h3>
                <p className={s.lead} style={{ fontSize: '1rem' }}>
                  {t(`landing.sellers.who.${value}.text`)}
                </p>
                <Button
                  radius="xl"
                  color="forest.9"
                  variant={active ? 'filled' : 'default'}
                  aria-pressed={active}
                  onClick={() => chooseAndScroll(value)}
                >
                  {active ? t('landing.sellers.who.chosen') : t('landing.sellers.who.choose')}
                </Button>
              </div>
            );
          })}
        </div>
      </section>

      <section ref={legalRef} className={`${s.section} ${s.faq}`}>
        <SectionHead eyebrow={t('landing.sellers.legal.eyebrow')} title={<Trans i18nKey="landing.sellers.legal.titleHtml" components={em} />}>
          <p className={s.muted}>{t('landing.sellers.legal.disclaimer')}</p>
        </SectionHead>
        <div data-reveal>
          <Disclosures
            key={segment}
            name="legal"
            open={t(`landing.sellers.legal.topics.${segment}.title`)}
            items={[
              ...segments.map((value) => {
                const sources = t(`landing.sellers.legal.topics.${value}.sources`, { returnObjects: true }) as readonly SourceLink[];
                return {
                  q: t(`landing.sellers.legal.topics.${value}.title`),
                  a: (
                    <>
                      <p>{t(`landing.sellers.legal.topics.${value}.text`)}</p>
                      <ul className={s.sourcesLight} style={{ marginTop: 0 }}>
                        {sources.map((src) => (
                          <li key={src.href}>
                            <a href={src.href} target="_blank" rel="noopener noreferrer">
                              {src.label}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </>
                  ),
                };
              }),
              { q: t('landing.sellers.legal.forbidden.title'), a: <p>{t('landing.sellers.legal.forbidden.text')}</p> },
            ]}
          />
        </div>
      </section>

      <FaqSection
        head={<SectionHead eyebrow={t('landing.sellers.faq.eyebrow')} title={<Trans i18nKey="landing.sellers.faq.titleHtml" components={em} />} />}
        items={faq}
        name="faq-sellers"
      />

      <CtaPanel
        id="pomoc"
        eyebrow={t('landing.sellers.helpCta.eyebrow')}
        title={<Trans i18nKey="landing.sellers.helpCta.titleHtml" components={em} />}
        text={t('landing.sellers.helpCta.text')}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            help.send();
          }}
        >
          <Group gap="sm" align="flex-end" wrap="wrap">
            <TextInput
              size="md"
              radius="xl"
              style={{ flex: '1 1 220px' }}
              placeholder={t('landing.sellers.helpCta.placeholder')}
              aria-label={t('landing.sellers.helpCta.placeholder')}
              value={help.place}
              onChange={(e) => help.setPlace(e.currentTarget.value)}
            />
            <Button type="submit" size="md" radius="xl" color="tomato.7" rightSection={<ArrowRight size={16} />}>
              {t('landing.sellers.helpCta.button')}
            </Button>
          </Group>
          <p className={s.lead} style={{ marginTop: '0.8rem', fontSize: '0.9rem' }}>
            {help.email}
          </p>
        </form>
      </CtaPanel>

      <PhotoCredits images={[main, back, front, 'jablon', 'miod-sloik', 'zbiory-ogrodek']} />
    </>
  );
};
