import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { HERO_VIDEO, IMAGE_CREDITS, type ImageCredit, type LandingImageKey } from '../logic/images';
import s from '../landing.module.css';

/** Podpisy zdjęć i wideo z otwartych zbiorów — wymagane licencjami CC BY / CC BY-SA. */
export const PhotoCredits = ({ images, video = false }: { images: readonly LandingImageKey[]; video?: boolean }) => {
  const { t } = useTranslation();
  const credits: ImageCredit[] = [
    ...(video ? [HERO_VIDEO.credit] : []),
    ...Array.from(new Set(images)).map((key) => IMAGE_CREDITS[key]),
  ];

  return (
    <aside className={s.credits} aria-label={t('landing.common.photos')}>
      {t('landing.common.photos')}:{' '}
      {credits.map((c, i) => (
        <Fragment key={c.page}>
          {i > 0 && ' · '}
          <a href={c.page} target="_blank" rel="noopener noreferrer">
            {t('landing.common.credit', { title: c.title, creator: c.creator, license: c.license })}
          </a>
        </Fragment>
      ))}
    </aside>
  );
};
