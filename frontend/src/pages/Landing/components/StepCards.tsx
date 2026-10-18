import type { CSSProperties, ReactNode } from 'react';
import { useReveal } from '../hooks/useReveal';
import s from '../landing.module.css';

export interface StepItem {
  title: string;
  text: string;
}

/** Kroki jako kremowe karty z bąblem ikony (kształt jak w logo i formularzu oferty). */
export const StepCards = ({ items, icons, head }: { items: readonly StepItem[]; icons: readonly ReactNode[]; head: ReactNode }) => {
  const ref = useReveal<HTMLElement>();
  const style = { '--cols': items.length } as CSSProperties;

  return (
    <section ref={ref} className={s.section}>
      {head}
      <ol className={s.steps} style={style}>
        {items.map((item, i) => (
          <li key={item.title} className={s.step} data-reveal>
            <span className={s.bubble} aria-hidden="true">
              {icons[i]}
            </span>
            <h3>{item.title}</h3>
            <p>{item.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
};
