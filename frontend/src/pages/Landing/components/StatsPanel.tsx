import type { ReactNode } from 'react';
import { useReveal } from '../hooks/useReveal';
import s from '../landing.module.css';

export interface StatItem {
  value: string;
  text: string;
}

export interface SourceLink {
  label: string;
  href: string;
}

/** Liczby na ciemnozielonym panelu (jak boks ceny oferty), ze źródłami drobnym drukiem. */
export const StatsPanel = ({
  eyebrow,
  title,
  items,
  sources,
  sourcesLabel,
}: {
  eyebrow: string;
  title: ReactNode;
  items: readonly StatItem[];
  sources: readonly SourceLink[];
  sourcesLabel: string;
}) => {
  const ref = useReveal<HTMLElement>();

  return (
    <section ref={ref} className={s.section}>
      <div className={s.forest} data-reveal>
        <p className={s.eyebrow}>{eyebrow}</p>
        <h2 className={s.h2}>{title}</h2>
        <div className={s.stats}>
          {items.map((item) => (
            <div key={item.value}>
              <div className={s.statValue}>{item.value}</div>
              <div className={s.statText}>{item.text}</div>
            </div>
          ))}
        </div>
        <ul className={s.sources}>
          <li>{sourcesLabel}:</li>
          {sources.map((src) => (
            <li key={src.href}>
              <a href={src.href} target="_blank" rel="noopener noreferrer">
                {src.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
