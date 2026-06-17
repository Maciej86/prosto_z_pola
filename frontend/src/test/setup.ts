// Rejestruje matchery DOM (np. toBeInTheDocument) dla każdego pliku testowego.
// Typy matcherów udostępnia wpis "@testing-library/jest-dom" w tsconfig.app.json (compilerOptions.types).
import '@testing-library/jest-dom';

// jsdom nie implementuje window.matchMedia — Mantine (MantineProvider, color scheme)
// go wymaga. Dokładamy minimalny stub, by można było renderować komponenty Mantine w testach.
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}
