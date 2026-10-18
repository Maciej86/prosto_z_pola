import { imageSrc, type LandingImageKey } from '../logic/images';

interface LandingImageProps {
  image: LandingImageKey;
  alt: string;
  /** Zdjęcie nad zgięciem: bez lazy-loadingu, wysoki priorytet. */
  priority?: boolean;
  sizes?: string;
}

/** Zdjęcie z rejestru (WebP 800/1600, srcset). Kadr i zaokrąglenia daje kontener `.photo`. */
export const LandingImage = ({ image, alt, priority = false, sizes = '(max-width: 640px) 100vw, 50vw' }: LandingImageProps) => {
  const { src, srcSet } = imageSrc(image);
  return (
    <img
      src={src}
      srcSet={srcSet}
      sizes={sizes}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
    />
  );
};
