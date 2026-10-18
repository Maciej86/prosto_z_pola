import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useReveal } from '../hooks/useReveal';
import s from '../landing.module.css';

export interface FaqEntry {
  q: string;
  a: ReactNode;
}

/**
 * Rozwijane pytania na natywnym `<details>` — wyglądają jak karty aplikacji, działają bez JS,
 * a odpowiedzi SĄ w HTML (także prerenderowanym) — ważne dla Google i botów AI.
 * (Akordeon Mantine ukrywa zwinięte panele w <Activity>, którego treść nie trafia do SSR.)
 */
export const Disclosures = ({ items, name, open }: { items: readonly FaqEntry[]; name: string; open?: string }) => (
  <div className={s.disclosures}>
    {items.map((item) => (
      <details key={item.q} className={s.disclosure} name={name} open={open === item.q || undefined}>
        <summary>
          {item.q}
          <ChevronDown size={18} className={s.chevron} aria-hidden="true" />
        </summary>
        <div className={s.disclosureBody}>{item.a}</div>
      </details>
    ))}
  </div>
);

/** FAQ — nagłówek obok, pytania jako rozwijane karty. */
export const FaqSection = ({ head, items, name }: { head: ReactNode; items: readonly FaqEntry[]; name: string }) => {
  const ref = useReveal<HTMLElement>();

  return (
    <section ref={ref} className={`${s.section} ${s.faq}`}>
      {head}
      <div data-reveal>
        <Disclosures items={items} name={name} />
      </div>
    </section>
  );
};
