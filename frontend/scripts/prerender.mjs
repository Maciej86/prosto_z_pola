// Prerender landingów Zielona Miedza do statycznego HTML (po `vite build`).
//
// 1. Buduje `src/prerender.tsx` w trybie SSR (Vite) do `dist-ssr/`.
// 2. Dla każdej ścieżki renderuje treść do #root i wstawia <head> (meta, OG, JSON-LD)
//    oraz arkusze CSS i preload JS leniwych tras (z manifestu Vite — bez tego strona
//    byłaby chwilę bez stylów).
// 3. Zapisuje `dist/<ścieżka>/index.html` i `dist/<ścieżka>.html`, `dist/robots.txt`, `dist/sitemap.xml`.
//    Serwer produkcyjny (nginx): try_files $uri $uri.html $uri/index.html /index.html;
//
// Adres produkcyjny: zmienna VITE_SITE_URL (domyślnie https://zielonamiedza.pl).
import { build } from 'vite';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const ssrOut = join(root, 'dist-ssr');
const siteUrl = (process.env.VITE_SITE_URL ?? 'https://zielonamiedza.pl').replace(/\/$/, '');

await build({
  root,
  logLevel: 'warn',
  build: { ssr: 'src/prerender.tsx', outDir: ssrOut, emptyOutDir: true },
});

const mod = await import(pathToFileURL(join(ssrOut, 'prerender.js')).href);
const template = readFileSync(join(dist, 'index.html'), 'utf8');
const manifest = JSON.parse(readFileSync(join(dist, '.vite', 'manifest.json'), 'utf8'));

/** CSS i JS (z zależnościami) dla listy modułów źródłowych — z manifestu Vite. */
const assetsFor = (sources) => {
  const css = new Set();
  const js = new Set();
  const visit = (key, seen = new Set()) => {
    if (seen.has(key)) return;
    seen.add(key);
    const entry = manifest[key];
    // Wpis główny (index.html) ma już swój CSS/JS w szablonie — pomijamy go.
    if (!entry || entry.isEntry) return;
    js.add(entry.file);
    (entry.css ?? []).forEach((f) => css.add(f));
    (entry.imports ?? []).forEach((k) => visit(k, seen));
  };
  sources.forEach((s) => visit(s));
  return { css: [...css], js: [...js] };
};

const written = [];
for (const path of mod.PATHS) {
  const html = await mod.render(path);
  const { css, js } = assetsFor(mod.SOURCE_MODULES[path]);
  const links = [
    ...css.map((f) => `<link rel="stylesheet" href="/${f}" />`),
    ...js.map((f) => `<link rel="modulepreload" href="/${f}" />`),
  ].join('\n    ');
  const page = template
    .replace(/<title>[\s\S]*?<\/title>/, mod.head(path, siteUrl))
    // Style landingu PO głównym CSS (jak w przeglądarce, gdzie leniwy CSS dochodzi później).
    .replace('</head>', `  ${links}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root">${html}</div>`);
  if (page === template) throw new Error(`Prerender ${path}: nie znaleziono znaczników w index.html`);
  const outDir = join(dist, path.replace(/^\//, ''));
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'index.html'), page);
  // Także płaski plik `/o-nas.html` — hostingi i serwery statyczne mapują `/o-nas` na niego
  // (bez tego część serwerów poda ogólny index.html aplikacji zamiast prerenderu).
  writeFileSync(join(dist, `${path.replace(/^\//, '')}.html`), page);
  written.push(path);
}

// robots.txt — wpuszczamy też boty AI (cytowania w ChatGPT/Perplexity/AI Overviews).
writeFileSync(
  join(dist, 'robots.txt'),
  [
    // Jedna grupa dla wszystkich: crawler stosuje TYLKO najbardziej szczegółową grupę, która
    // go wymienia (RFC 9309), więc osobne grupy botów AI z samym „Allow: /” zniosłyby blokady.
    // Boty AI wymieniamy jawnie — to sygnał, że treść publiczna jest dla nich dostępna.
    'User-agent: *',
    'User-agent: GPTBot',
    'User-agent: PerplexityBot',
    'User-agent: ClaudeBot',
    'User-agent: Google-Extended',
    'Allow: /',
    'Disallow: /konto',
    'Disallow: /admin',
    'Disallow: /r/',
    '',
    `Sitemap: ${siteUrl}/sitemap.xml`,
    '',
  ].join('\n'),
);

const today = new Date().toISOString().slice(0, 10);
const urls = ['/', ...mod.PATHS.filter((p) => mod.inSitemap(p)), '/wydarzenia'];
writeFileSync(
  join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${siteUrl}${u}</loc><lastmod>${today}</lastmod></url>`)
    .join('\n')}\n</urlset>\n`,
);

rmSync(ssrOut, { recursive: true, force: true });
console.log(`prerender: ${written.join(', ')} · robots.txt · sitemap.xml (${siteUrl})`);
