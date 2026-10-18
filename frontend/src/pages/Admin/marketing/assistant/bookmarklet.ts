/**
 * Kod zakładki „Wyślij do asystenta”: na stronie Facebooka zaznaczasz tekst posta i klikasz
 * zakładkę → otwiera się panel z wklejonym tekstem i adresem. Nic nie jest pobierane
 * automatycznie — to Ty wskazujesz, co przekazać (zgodnie z regulaminem Meta).
 */
export const buildBookmarklet = (origin: string): string =>
  `javascript:(()=>{const t=String(window.getSelection()).slice(0,2500);` +
  `window.open('${origin}/admin/asystent?url='+encodeURIComponent(location.href)+'&text='+encodeURIComponent(t),'_blank');})()`;
