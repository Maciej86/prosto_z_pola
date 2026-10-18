import { useTranslation } from 'react-i18next';
import { ActionIcon } from '@mantine/core';
import { Pause, Play } from 'lucide-react';
import { useParallax } from '../hooks/useParallax';
import { useHeroVideo } from '../hooks/useHeroVideo';
import { HERO_VIDEO, type LandingImageKey } from '../logic/images';
import { LandingImage } from './LandingImage';
import s from '../landing.module.css';

type Main = { video: true; label: string } | { video?: false; image: LandingImageKey; alt: string };

interface HeroCollageProps {
  main: Main;
  back: { image: LandingImageKey; alt: string };
  front: { image: LandingImageKey; alt: string };
}

/** Wideo w kadrze — logika (autostart, pauza poza ekranem, oszczędzanie danych) w hooku. */
const HeroVideo = ({ label }: { label: string }) => {
  const { t } = useTranslation();
  const { ref, playing, toggle } = useHeroVideo();
  return (
    <>
      <video
        ref={ref}
        muted
        loop
        playsInline
        preload="metadata"
        poster={HERO_VIDEO.poster}
        aria-label={label}
      >
        <source src={HERO_VIDEO.src} type="video/webm" />
      </video>
      <ActionIcon
        className={s.videoToggle}
        variant="white"
        color="dark"
        radius="xl"
        size="lg"
        onClick={toggle}
        aria-label={playing ? t('landing.common.pauseVideo') : t('landing.common.playVideo')}
      >
        {playing ? <Pause size={16} /> : <Play size={16} />}
      </ActionIcon>
    </>
  );
};

/**
 * Kolaż w hero: duży kadr (wideo albo zdjęcie) i dwa mniejsze zdjęcia na różnych
 * „głębokościach” — przesuwają się za kursorem (paralaksa), a za nimi biegnie zielony
 * pas miedzy. Na telefonie warstwy delikatnie się unoszą same.
 */
export const HeroCollage = ({ main, back, front }: HeroCollageProps) => {
  const { ref, idle } = useParallax<HTMLDivElement>();

  return (
    <div ref={ref} className={`${s.collage} ${idle ? s.collageIdle : ''}`}>
      <div className={s.band} aria-hidden="true" />
      <div className={s.layerMain}>
        <div className={s.photo}>
          {main.video ? <HeroVideo label={main.label} /> : <LandingImage image={main.image} alt={main.alt} priority />}
        </div>
      </div>
      <div className={s.layerBack}>
        <div className={s.photo}>
          <LandingImage image={back.image} alt={back.alt} priority sizes="(max-width: 1000px) 40vw, 240px" />
        </div>
      </div>
      <div className={s.layerFront}>
        <div className={s.photo}>
          <LandingImage image={front.image} alt={front.alt} priority sizes="(max-width: 1000px) 45vw, 280px" />
        </div>
      </div>
    </div>
  );
};
