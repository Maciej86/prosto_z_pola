import { useEffect, useRef } from 'react';

/**
 * Wejście sekcji: elementy z atrybutem `data-reveal` dostają klasę `is-in`, gdy sekcja
 * pojawi się w widoku (raz). Kolejne elementy mają opóźnienie przez `--i` (stagger).
 *
 * Bez JS / przy prerenderze treść jest widoczna od razu — ukrywamy ją tylko, gdy
 * kontener ma klasę `reveal-ready` (dodawaną tutaj, po stronie klienta). Przy
 * `prefers-reduced-motion` CSS wyłącza przesunięcia.
 */
export const useReveal = <T extends HTMLElement>() => {
  const ref = useRef<T>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    root.classList.add('reveal-ready');
    const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    targets.forEach((el, i) => el.style.setProperty('--i', String(i % 6)));

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    targets.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return ref;
};
