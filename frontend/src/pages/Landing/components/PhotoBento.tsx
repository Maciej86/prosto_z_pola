import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useReveal } from '../hooks/useReveal';
import { LandingImage } from './LandingImage';
import type { LandingImageKey } from '../logic/images';
import s from '../landing.module.css';

export interface BentoItem {
  name: string;
  detail: string;
  href: string;
  image: LandingImageKey;
  /** Układ kafla w mozaice. */
  span?: 'wide' | 'tall';
}

/** Mozaika soczystych zdjęć z etykietą-pigułką; kafel prowadzi do właściwej wersji /sprzedawaj. */
export const PhotoBento = ({ head, items }: { head: ReactNode; items: readonly BentoItem[] }) => {
  const ref = useReveal<HTMLElement>();

  return (
    <section ref={ref} className={s.section}>
      {head}
      <div className={s.bento}>
        {items.map((item) => (
          <Link
            key={item.name}
            to={item.href}
            className={[s.tile, item.span === 'wide' && s.tileWide, item.span === 'tall' && s.tileTall].filter(Boolean).join(' ')}
            data-reveal
          >
            <LandingImage image={item.image} alt="" sizes="(max-width: 1000px) 50vw, 25vw" />
            <span className={s.tileLabel}>
              <span className={s.tileName}>{item.name}</span>
              <span className={s.tileDetail}>{item.detail}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
};
