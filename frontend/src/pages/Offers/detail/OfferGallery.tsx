import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { assetUrl } from '../../../api/uploads';
import classes from './OfferDetail.module.css';

/** Galeria zdjęć oferty: duże zdjęcie + miniatury. Fallback (ikona kategorii) gdy brak zdjęć. */
export const OfferGallery = ({
  photos,
  fallbackIcon,
}: {
  photos: string[];
  fallbackIcon: string | null;
}) => {
  const { t } = useTranslation();
  const [active, setActive] = useState(0);
  // Reset wyboru przy zmianie oferty zapewnia `key={offer.id}` na komponencie
  // (OfferPage) — router reużywa stronę przy zmianie :id, więc bez remountu
  // zostałby indeks z poprzedniej oferty. Clamp poniżej chroni dodatkowo.
  const current = active < photos.length ? active : 0;

  if (photos.length === 0) {
    return (
      <div className={classes.galleryMain}>
        <span className={classes.galleryEmpty}>{fallbackIcon ?? '🧺'}</span>
      </div>
    );
  }

  return (
    <div>
      <div className={classes.galleryMain}>
        <img src={assetUrl(photos[current])} alt="" />
      </div>
      {photos.length > 1 && (
        <div className={classes.thumbs}>
          {photos.map((p, i) => (
            <button
              key={`${p}-${i}`}
              type="button"
              className={`${classes.thumb} ${i === current ? classes.thumbActive : ''}`}
              onClick={() => setActive(i)}
              aria-label={t('browse.card.photoDot', { n: i + 1 })}
            >
              <img src={assetUrl(p)} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
