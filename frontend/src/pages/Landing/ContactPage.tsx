import { useTranslation } from 'react-i18next';
import { Button } from '@mantine/core';
import { Mail } from 'lucide-react';
import { usePageMeta } from './hooks/usePageMeta';
import s from './landing.module.css';

interface ContactTopic {
  h: string;
  p: string;
}

/** /kontakt — adres zespołu (jeden klucz i18n: landing.brand.contactEmail). */
export const ContactPage = () => {
  const { t } = useTranslation();
  usePageMeta('/kontakt');
  const email = t('landing.brand.contactEmail');
  const topics = t('legal.contact.topics', { returnObjects: true }) as readonly ContactTopic[];

  return (
    <article className={s.doc}>
      <h1 className={s.title}>{t('legal.contact.title')}</h1>
      <p className={s.lead}>{t('legal.contact.intro')}</p>
      <Button
        component="a"
        href={`mailto:${email}`}
        mt="lg"
        size="md"
        radius="xl"
        color="tomato.7"
        leftSection={<Mail size={16} />}
      >
        {email}
      </Button>
      {topics.map((topic) => (
        <section key={topic.h}>
          <h2>{topic.h}</h2>
          <p>{topic.p}</p>
        </section>
      ))}
    </article>
  );
};
