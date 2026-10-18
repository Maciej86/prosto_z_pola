import type { ReactNode } from 'react';
import { useReveal } from '../hooks/useReveal';
import s from '../landing.module.css';

export interface FeatureItem {
  title: string;
  text: string;
}

/** Małe karty z bąblem ikony — zalety i zasady zaufania. */
export const FeatureCards = ({ head, items, icons }: { head: ReactNode; items: readonly FeatureItem[]; icons: readonly ReactNode[] }) => {
  const ref = useReveal<HTMLElement>();

  return (
    <section ref={ref} className={s.section}>
      {head}
      <div className={s.features}>
        {items.map((item, i) => (
          <div key={item.title} className={s.feature} data-reveal>
            <span className={s.bubble} aria-hidden="true">
              {icons[i]}
            </span>
            <div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
