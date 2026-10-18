import { useEffect, useRef, useState } from 'react';

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

/** Czy oszczędzamy: „ogranicz ruch”, tryb oszczędzania danych albo wolna sieć (2G). */
const shouldHoldStill = (): boolean => {
  if (typeof window === 'undefined') return true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  return !!conn && (conn.saveData === true || /(^|-)2g$/.test(conn.effectiveType ?? ''));
};

/** `play()` zwraca obietnicę w nowych przeglądarkach; w starych (i w jsdom) — nic. */
const safePlay = (video: HTMLVideoElement): Promise<void> => {
  try {
    const result = video.play() as Promise<void> | undefined;
    return result && typeof result.then === 'function' ? result : Promise.reject(new Error('play unsupported'));
  } catch (e) {
    return Promise.reject(e);
  }
};

/**
 * Wideo w hero: wyciszona pętla z plakatem. Startuje tylko, gdy użytkownik nie prosi
 * o mniej ruchu i nie oszczędza danych (słaby internet na wsi). Pauzuje się poza ekranem.
 * Przycisk pauzy jest obowiązkowy (WCAG 2.2.2 — ruch dłuższy niż 5 s).
 */
export const useHeroVideo = () => {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const userPaused = useRef(false);

  useEffect(() => {
    const video = ref.current;
    if (!video || shouldHoldStill()) return;
    const play = () => {
      if (userPaused.current) return;
      void safePlay(video).then(
        () => setPlaying(true),
        () => setPlaying(false),
      );
    };
    const pause = () => {
      video.pause();
      setPlaying(false);
    };
    if (typeof IntersectionObserver === 'undefined') {
      play();
      return;
    }
    const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? play() : pause()), {
      threshold: 0.25,
    });
    io.observe(video);
    return () => io.disconnect();
  }, []);

  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    if (video.paused) {
      userPaused.current = false;
      void safePlay(video).then(
        () => setPlaying(true),
        () => setPlaying(false),
      );
    } else {
      userPaused.current = true;
      video.pause();
      setPlaying(false);
    }
  };

  return { ref, playing, toggle };
};
