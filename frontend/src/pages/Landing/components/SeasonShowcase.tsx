import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@mantine/core';
import { ArrowRight } from 'lucide-react';
import { useSeasonShowcase } from '../hooks/useSeasonShowcase';
import { useReveal } from '../hooks/useReveal';
import { LandingImage } from './LandingImage';
import { SectionHead } from './SectionHead';
import s from '../landing.module.css';

/** „Co teraz dojrzewa?” — pigułki produktów; wybór podmienia zdjęcie i opis. Domyślnie bieżący miesiąc. */
export const SeasonShowcase = () => {
  const { t } = useTranslation();
  const { items, selected, select, inSeasonNow, catalogHref } = useSeasonShowcase();
  const ref = useReveal<HTMLElement>();
  const name = t(`landing.season.items.${selected.key}.name`);

  return (
    <section ref={ref} className={s.section}>
      <SectionHead
        eyebrow={t('landing.season.eyebrow')}
        title={<Trans i18nKey="landing.season.titleHtml" components={{ em: <em /> }} />}
      />
      <div className={s.season}>
        <div className={s.seasonPhoto} data-reveal>
          <LandingImage key={selected.image} image={selected.image} alt={name} sizes="(max-width: 1000px) 100vw, 55vw" />
        </div>
        <div className={s.seasonSide} data-reveal>
          <div className={s.chips} role="group" aria-label={t('landing.season.eyebrow')}>
            {items.map((item) => {
              const active = item.key === selected.key;
              return (
                <Button
                  key={item.key}
                  radius="xl"
                  size="sm"
                  color="forest.9"
                  variant={active ? 'filled' : 'default'}
                  aria-pressed={active}
                  onClick={() => select(item.key)}
                >
                  {t(`landing.season.items.${item.key}.name`)}
                  {inSeasonNow(item.key) && <span className={s.now}>· {t('landing.common.now')}</span>}
                </Button>
              );
            })}
          </div>
          <div className={s.forest} aria-live="polite">
            <p className={s.eyebrow}>{t(`landing.season.items.${selected.key}.months`)}</p>
            <h3 className={s.h2}>{name}</h3>
            <p className={s.lead} style={{ margin: '0.8rem 0 1.2rem' }}>
              {t(`landing.season.items.${selected.key}.text`)}
            </p>
            <Button component={Link} to={catalogHref} radius="xl" color="tomato.7" rightSection={<ArrowRight size={16} />}>
              {t('landing.season.cta', { name: name.toLowerCase() })}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
};
