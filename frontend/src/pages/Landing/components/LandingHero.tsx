import type { ReactNode } from 'react';
import s from '../landing.module.css';

interface LandingHeroProps {
  eyebrow: string;
  /** Nagłówek już przetłumaczony (<Trans> z akcentem w <em>). */
  title: ReactNode;
  sub: string;
  /** Element nad nadtytułem (np. przełącznik grup sprzedających). */
  above?: ReactNode;
  /** Działanie: wyszukiwarka albo przyciski. */
  children?: ReactNode;
  /** Kolaż zdjęć/wideo po prawej. */
  visual: ReactNode;
}

/** Hero landingów — ta sama typografia co strona główna, z interaktywnym kolażem obok. */
export const LandingHero = ({ eyebrow, title, sub, above, children, visual }: LandingHeroProps) => (
  <section className={s.hero}>
    <div className={s.blob} aria-hidden="true" />
    <div className={s.heroText}>
      {above}
      <p className={s.eyebrow}>{eyebrow}</p>
      <h1 className={s.title}>{title}</h1>
      <p className={s.lead}>{sub}</p>
      {children}
    </div>
    {visual}
  </section>
);
