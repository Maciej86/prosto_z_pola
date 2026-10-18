/**
 * Kod zakładki „Wyślij do asystenta”: na stronie Facebooka zaznaczasz tekst posta i klikasz
 * zakładkę → otwiera się panel z wklejonym tekstem i adresem. Nic nie jest pobierane
 * automatycznie — to Ty wskazujesz, co przekazać (zgodnie z regulaminem Meta).
 *
 * Prywatność: tekst cudzego posta idzie po „#” (fragment adresu NIE jest wysyłany do serwera,
 * więc nie trafi do logów), a asystent czyści adres zaraz po odczycie (nie zostaje w historii).
 * Adres posta bez parametrów śledzących (`?__cft__…`). `noopener` — nowa karta nie ma dostępu
 * do karty Facebooka.
 */
export const buildBookmarklet = (origin: string): string =>
  `javascript:(()=>{const t=String(window.getSelection()).slice(0,2500);` +
  `const p=new URLSearchParams({url:location.origin+location.pathname,text:t});` +
  `window.open('${origin}/admin/asystent#'+p.toString(),'_blank','noopener');})()`;

/** Odczyt danych z fragmentu adresu (#url=…&text=…) przekazanych przez zakładkę. */
export const readBookmarkletHash = (hash: string): { text: string; url: string } => {
  const p = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  return { text: p.get('text') ?? '', url: p.get('url') ?? '' };
};
