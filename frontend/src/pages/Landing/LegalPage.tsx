import { useTranslation } from 'react-i18next';
import { usePageMeta } from './hooks/usePageMeta';
import s from './landing.module.css';

interface LegalSection {
  h: string;
  p: readonly string[];
}

// Data wersji roboczej dokumentów (zmieniamy przy każdej istotnej zmianie treści).
const DRAFT_DATE = '18.10.2026';

/** /regulamin i /prywatnosc — PROJEKTY dokumentów do weryfikacji prawnika. */
export const LegalPage = ({ doc }: { doc: 'terms' | 'privacy' }) => {
  const { t } = useTranslation();
  usePageMeta(doc === 'terms' ? '/regulamin' : '/prywatnosc');
  const sections = t(`legal.${doc}.sections`, { returnObjects: true }) as readonly LegalSection[];

  return (
    <article className={s.doc}>
      <h1 className={s.title}>{t(`legal.${doc}.title`)}</h1>
      <p className={s.docNotice}>
        {t('legal.draftNotice')}
        <br />
        <span className={s.muted}>{t('legal.updated', { date: DRAFT_DATE })}</span>
      </p>
      {sections.map((sec) => (
        <section key={sec.h}>
          <h2>{sec.h}</h2>
          {sec.p.map((para) => (
            <p key={para}>{para}</p>
          ))}
        </section>
      ))}
    </article>
  );
};
