import type { ReactNode } from 'react';
import s from '../landing.module.css';

/** Nagłówek sekcji jak w aplikacji: nadtytuł wersalikami + Fraunces z pomidorową kursywą. */
export const SectionHead = ({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children?: ReactNode }) => (
  <div className={s.sectionHead} data-reveal>
    <p className={s.eyebrow}>{eyebrow}</p>
    <h2 className={s.h2}>{title}</h2>
    {children}
  </div>
);
