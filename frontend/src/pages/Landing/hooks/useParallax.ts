import { useEffect, useRef, useState } from 'react';

/**
 * Paralaksa kolażu w hero: pozycja kursora nad kolażem (−1…1) trafia do zmiennych CSS
 * `--px`/`--py`, a każda warstwa przesuwa się o swoją „głębokość” (CSS). Bez kursora
 * (telefon, tablet) albo przy „ogranicz ruch” — tryb spoczynkowy: delikatne unoszenie
 * warstw samą animacją CSS (klasa `idle`), przy reduced motion wyłączane w CSS.
 */
export const useParallax = <T extends HTMLElement>() => {
  const ref = useRef<T>(null);
  const [idle, setIdle] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined' || !window.matchMedia) return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reduced) return;
    // Kursor dostępny → paralaksa zamiast animacji spoczynkowej.
    const enable = window.requestAnimationFrame(() => setIdle(false));

    let frame = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = ((e.clientY - r.top) / r.height) * 2 - 1;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty('--px', Math.max(-1, Math.min(1, x)).toFixed(3));
        el.style.setProperty('--py', Math.max(-1, Math.min(1, y)).toFixed(3));
      });
    };
    const onLeave = () => {
      cancelAnimationFrame(frame);
      el.style.setProperty('--px', '0');
      el.style.setProperty('--py', '0');
    };
    // Nasłuch na całym hero (rodzic), żeby ruch czuć też nad tekstem obok.
    const host = el.parentElement ?? el;
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(enable);
      cancelAnimationFrame(frame);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return { ref, idle };
};
