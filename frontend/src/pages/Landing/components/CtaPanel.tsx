import type { ReactNode } from 'react';
import { useReveal } from '../hooks/useReveal';
import s from '../landing.module.css';

/** Zamknięcie strony: ciemnozielony panel z nagłówkiem i działaniem (wyszukiwarka/formularz). */
export const CtaPanel = ({
  id,
  eyebrow,
  title,
  text,
  children,
}: {
  id?: string;
  eyebrow: string;
  title: ReactNode;
  text: string;
  children: ReactNode;
}) => {
  const ref = useReveal<HTMLElement>();

  return (
    <section ref={ref} id={id} className={s.section}>
      <div className={s.ctaPanel} data-reveal>
        <div>
          <p className={s.eyebrow}>{eyebrow}</p>
          <h2 className={s.h2}>{title}</h2>
          <p className={s.lead} style={{ marginTop: '0.8rem' }}>
            {text}
          </p>
        </div>
        <div>{children}</div>
      </div>
    </section>
  );
};
