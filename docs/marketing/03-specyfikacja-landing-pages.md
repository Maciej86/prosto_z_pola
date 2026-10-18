# 03 · Specyfikacja landing page'y: Zielona Miedza

**Data:** 2026-10-18 · **Status:** ✅ zaakceptowana z decyzjami autora (sekcja 0), wdrożenie w toku

## 0. Decyzje autora (18.10.2026), mają pierwszeństwo przed resztą dokumentu
1. **Strona główna: wariant B.** Katalog zostaje na `/`. LP zbiorczy trafia pod **`/o-nas`**, a LP pod `/kupuj` i `/sprzedawaj`. Link „Oferty” prowadzi do `/`.
2. **Zakres wdrożenia:** 3 LP + nowe elementy z P0. **Istniejąca aplikacja zostaje bez zmian** (strona główna, strona oferty, logowanie, marka „Prosto z Pola”). LP mają własny layout (nagłówek i stopka) w marce Zielona Miedza. **Rebranding istniejącego UI później.**
   - W zakresie: meta, OG i prerender LP; robots.txt; sitemap.xml; strony Regulamin, Prywatność i Kontakt (projekt treści do weryfikacji prawnika); funkcja `track()` bez narzędzia.
   - Poza zakresem (dotykają istniejących ekranów): P0.1 zmyślone liczby na logowaniu, P0.2 rebranding, favicon, P0.5 rola z URL i powrót do oferty, P0.7 dostawca map, P0.8 OG ofert.
3. **Analityka:** na razie bez narzędzia. Funkcja `track()` i zdarzenia są przygotowane, narzędzie podłączymy później.
4. **Program „Gospodarstwo założycielskie”:** NIE (sekcja usunięta z `/sprzedawaj`).
5. Kontakt do „Pomóż mi zacząć” i strony Kontakt: na razie placeholder w jednym kluczu i18n (do podania przez autora).

> **Świadome konsekwencje:**
> - (a) przejście z LP „Zielona Miedza” do katalogu „Prosto z Pola” pokazuje dwie nazwy, dopóki nie zrobimy rebrandingu;
> - (b) zmyślone liczby na logowaniu i kafelki OSM trzeba naprawić **przed publiczną promocją**.
**Podstawa:** [01-analiza](01-analiza.md) · [02-nazwa-marki](02-nazwa-marki.md) · kontekst produktu [`.agents/product-marketing.md`](../../.agents/product-marketing.md)
**Użyte skille:** site-architecture, copywriting, cro, product-marketing, programmatic-seo, ai-seo
(przez research), marketing-psychology (zasady), design-taste-frontend (proces wdrożenia).

> **Marka:** Zielona Miedza · **Hasło:** *Zebrane rano. Pachnie polem.*
> **Trzy strony:**
> - **LP zbiorczy** `/`: strona główna marki;
> - **LP dla kupujących** `/kupuj`;
> - **LP dla sprzedających** `/sprzedawaj` (gospodarstwa · wytwórcy · ogródki).

---

### 0b. Druga runda decyzji autora (18.10.2026, po obejrzeniu pierwszej wersji) — NADRZĘDNE
1. **Spójność z aplikacją:** landingi w **wspólnym `Layout`** (ten sam nagłówek i stopka co katalog i strona oferty),
   te same zaokrąglenia, przyciski-pigułki, karty, nadtytuły, pomidorowa kursywa. Osobny layout z pierwszej wersji usunięty.
2. **Menu w nagłówku:** „O nas ▾” → Jak to działa (`/o-nas`), Dla kupujących, Dla sprzedających; na telefonie burger + szuflada.
   Stopka dostała linki: Jak to działa, Dla kupujących, Dla sprzedających, Kontakt, Regulamin, Prywatność.
3. **Marka:** na razie **„Prosto z Pola”** (z `brand.name`); teksty landingów bez nazwy marki — rebranding później jednym kluczem.
4. **Mocniej wizualnie:** wideo w hero (wyciszona pętla z truskawkami, pauza, oszczędzanie danych), interaktywny kolaż
   (paralaksa za kursorem, na telefonie delikatne unoszenie), soczyste zdjęcia z jednakową obróbką „HDR”.
5. **Zdjęcia z seeda nie używamy** (nieznane źródło) — tylko wolne licencje z podpisami.
6. **Motyw miedzy:** tylko jako akcent (zielony pas za kolażem w hero).

## 1. Cele i miary sukcesu

| Strona | Główny cel (1 CTA) | Cel poboczny | KPI (po wdrożeniu analityki) |
|---|---|---|---|
| `/` zbiorczy | przejście do ofert w okolicy (wyszukiwarka) | rozdzielenie ruchu: kupuję / sprzedaję | % wizyt z wyszukaniem, CTR do `/kupuj` i `/sprzedawaj` |
| `/kupuj` | „Pokaż, co jest w okolicy” (katalog z lokalizacją) | samozbiory i wydarzenia, zapis „Biorę udział” | CTR do katalogu, liczba rezerwacji z tej sesji |
| `/sprzedawaj` | „Wystaw pierwszą ofertę za darmo” (rejestracja jako sprzedający) | kontakt „pomóż mi zacząć” | rozpoczęte rejestracje, **opublikowana pierwsza oferta w ciągu 7 dni** |

**Zasada nadrzędna: zero zmyślonych liczb.** Liczniki na stronach pochodzą wyłącznie z API (prawdziwe
dane) i pokazują się dopiero powyżej progu (np. ≥ 20 aktywnych ofert). Wcześniej stoi tekst
„Startujemy w Wielkopolsce, bądź wśród pierwszych”. Dane rynkowe (skup i sklep, Instytut Grunt)
zawsze podajemy ze źródłem drobnym drukiem.

---

## 2. Architektura informacji (site-architecture)

### 2.1 Decyzja: co jest na stronie głównej
| | Wariant **A (rekomendowany)** | Wariant B |
|---|---|---|
| `/` | **LP zbiorczy** z wyszukiwarką lokalizacji w hero (1 klik do ofert) | katalog ofert (jak dziś) |
| katalog | `/oferty` (+ przekierowanie `/?q=…` → `/oferty?q=…`, żeby stare linki z filtrami działały) | `/` |
| LP zbiorczy | `/` | `/o-nas` |
| Za | zimny ruch (PR, Facebook, ulotki) od razu dostaje wyjaśnienie i zaufanie, a powracający są 1 klik od ofert; mocniejsze SEO strony głównej | zero zmian w routingu; powracający od razu widzą oferty |
| Przeciw | zmiana adresu katalogu (ze zgodnym przekierowaniem) | przy kilku ofertach na mapie pierwsze wrażenie to pustka, a LP zbiorczy staje się stroną drugiego rzędu |

### 2.2 Hierarchia (wariant A)
```
Zielona Miedza (/)                         ← LP zbiorczy
├── Oferty (/oferty)                       ← dotychczasowy katalog (lista + filtry)
│   └── Oferta (/oferta/:id)
├── Dla kupujących (/kupuj)                ← LP
├── Dla sprzedających (/sprzedawaj)        ← LP; ?dla=gospodarstwo|wytworca|ogrodek
├── Wydarzenia i samozbiory (/wydarzenia)
│   └── Wydarzenie (/wydarzenia/:slug-id)
├── Gospodarstwo (/gospodarstwo/:slug-id)
├── Regulamin (/regulamin) · Prywatność (/prywatnosc) · Kontakt (/kontakt)   ← NOWE (treść prawna: prawnik)
└── [faza 2] Samozbiory SEO (/samozbiory/[owoc], /samozbiory/wielkopolskie, /samozbiory/poznan)
```

### 2.3 Nawigacja
- **Nagłówek publiczny** (5 pozycji + CTA): `Logo Zielona Miedza` · Oferty · Samozbiory i wydarzenia ·
  Dla kupujących · Dla sprzedających · [Zaloguj] · **[Wystaw ofertę]** (przycisk pomidorowy, prowadzi do `/sprzedawaj`).
- **Telefon:** menu burger (Mantine `Burger` + `Drawer`). Dziś na telefonie publiczna nawigacja
  znika (`Layout.tsx:40`), co trzeba naprawić przy okazji.
- **Stopka** (4 kolumny):
  - *Kupuj*: Oferty, Samozbiory i wydarzenia, Jak kupować;
  - *Sprzedawaj*: Dla gospodarstw, Dla wytwórców, Ogródki i działki, Jak legalnie sprzedawać;
  - *Zielona Miedza*: O nas, Kontakt, Dla mediów;
  - *Zasady*: Regulamin, Prywatność, Bezpieczeństwo i zgłoszenia.
  - Pod spodem: hasło, © 2026 i ikony profili społecznościowych (gdy będą).
- **Linkowanie wewnętrzne:**
  - LP zbiorczy linkuje do obu LP i do katalogu;
  - oba LP linkują do katalogu, wydarzeń i do siebie nawzajem („Sprzedajesz? →”, „Szukasz świeżych? →”);
  - każda oferta i profil gospodarstwa ma w stopce link „Sprzedajesz? Wystaw za darmo”.

---

## 3. Przekaz (messaging)

| Poziom | Treść |
|---|---|
| Obietnica marki | Świeże jedzenie prosto od ludzi z okolicy: zbierz sam albo odbierz gotowe |
| Hasło | *Zebrane rano. Pachnie polem.* |
| Dla kupujących | Nie jedziesz w ciemno: widzisz, co dziś jest dostępne, za ile i jak odebrać; rezerwujesz, odbierasz z kodem QR |
| Dla sprzedających | Twoja cena, Twoi sąsiedzi, 0 zł i 0% prowizji; płatność do ręki |
| Dla ogródków | Masz nadwyżki? Niech się nie zmarnują: oddaj albo sprzedaj sąsiadom |
| Dowody | Opinie tylko po potwierdzonej rezerwacji · rezerwację potwierdza sprzedający · bez numerów telefonów · dane rynkowe ze źródłami |

**Słownik:**

| Używamy | Nie używamy |
|---|---|
| świeże, zebrane rano, z krzaka, z sadu | „eko”, „bio”, „ekologiczne”: terminy prawnie chronione (UE 2018/848) |
| zbierz sam, samozbiór, odbierz gotowe | „najtaniej”, „taniej niż w sklepie” jako obietnica |
| od rolnika, z gospodarstwa, od gospodarza | „zweryfikowany” (dopóki nie ma weryfikacji) |
| sąsiad zza miedzy, z okolicy | „platforma”, „ekosystem”, „rewolucja” |
| uczciwa cena, bez pośredników | wino i alkohol w treściach i grafikach |
| nic się nie zmarnuje | |

Ton: na „Ty”, ciepło i konkretnie, krótkie zdania, bez wykrzykników. Nadtytuł nad serifowym
nagłówkiem z akcentem *kursywą* (jak w obecnym UI).

---

## 4. LP zbiorczy `/`

**Odbiorca:** zimny ruch (PR, Facebook, ulotka z kodem QR, wyszukiwarka marki) oraz powracający.
**Jedno zadanie:** „sprawdź, co jest w okolicy”. Drugie: skierować sprzedających na `/sprzedawaj`.

| # | Sekcja | Zawartość | CTA | Dane |
|---|---|---|---|---|
| 1 | **Hero** | nadtytuł · H1 · podtytuł · **wyszukiwarka** (miejscowość lub „Użyj mojej lokalizacji” + promień 10/25/50 km) · pod spodem dwa linki: *Kupuję →* / *Sprzedaję lub oddaję →* | **Pokaż oferty w okolicy** → `/oferty?…` | geokodowanie (dziś Nominatim, patrz P0) |
| 2 | **Dziś na Zielonej Miedzy** | pasek prawdziwych aktywnych ofert (zdjęcie, nazwa, cena, gospodarstwo, odbiór). Przy < 6 ofertach zamiast paska kafle kategorii i tekst „Startujemy w Wielkopolsce, bądź wśród pierwszych” | „Zobacz wszystkie” | `GET /api/public/offers` |
| 3 | **Jak to działa** | 3 kroki z ikonami: *Znajdź na mapie* → *Zarezerwuj ilość* → *Odbierz z kodem QR albo zbierz sam* | — | — |
| 4 | **Zbierz sam albo odbierz gotowe** | dwie karty: „Gotowe do odbioru” (skrzynki, słoiki, sery) vs „Zbierz sam” (taniej; samozbiór z pola i sadu) | „Zobacz samozbiory” → `/wydarzenia` lub filtr katalogu | — |
| 5 | **Kto sprzedaje** | 3 karty person: *Gospodarstwa i sady* · *Pasieki, serownie, spiżarnie* · *Ogródki i działki* | każda → `/sprzedawaj?dla=…` | — |
| 6 | **Dlaczego to ma sens** | 3 fakty ze źródłami: skup ok. 60 gr/kg jabłek vs ~3,99 zł/kg w sklepie; „23% chce kupować od rolnika, ale nie wie gdzie”; 4,8 mln t marnowanej żywności rocznie | — | statyczne, źródła drobnym drukiem |
| 7 | **Samozbiory i wydarzenia** | najbliższe wydarzenia z API; bez nich **kalendarz sezonów** (truskawki V–VI, czereśnie VI–VII, maliny VII, borówki VII–IX, jabłka VIII–X, dynie IX–X, miody V–VIII, sery i słoiki cały rok) | „Wszystkie wydarzenia” | `GET /api/events` (publiczne) |
| 8 | **Zaufanie** | 4 punkty: *Opinie tylko po potwierdzonej rezerwacji* · *Rezerwację potwierdza sprzedający* · *Bez numerów telefonów* · *0 zł, 0% prowizji, płacisz do ręki* | — | — |
| 9 | **FAQ** | 6 pytań (Accordion): Czy muszę mieć konto? · Jak płacę? · Skąd wiem, że to prawdziwy rolnik? · Co to samozbiór? · Czy produkty są ekologiczne? · Ile kosztuje wystawienie oferty? | — | FAQPage (schema) |
| 10 | **Finał** | dwie karty obok siebie: *Szukam świeżych* / *Mam co sprzedać lub oddać* | → `/kupuj` / `/sprzedawaj` | — |

**Copy, hero (warianty do wyboru lub testu):**
- Nadtytuł: *Zebrane rano. Pachnie polem.*
- H1 **A:** „Świeże od sąsiada *zza miedzy*.” (marka i lokalność; nawiązuje do nazwy)
- H1 **B:** „Co dziś *dojrzało* w Twojej okolicy?” (obecne copy aplikacji; pytanie angażuje i od razu zaprasza do wyszukania)
- H1 **C:** „Zbierz sam albo odbierz *gotowe*.” (najjaśniej mówi, jak działa produkt)
- Podtytuł: „Owoce, warzywa, miody, sery i słoiki od rolników, gospodarzy i sąsiadów z ogródkiem.
  Sprawdź, co jest blisko, zarezerwuj i odbierz, albo zbierz sam.”
- **Rekomendacja:** H1 A + nadtytuł z hasłem. Strona główna buduje markę, a B wykorzystamy na `/kupuj`.

**Odpowiedź FAQ „Czy produkty są ekologiczne?”** (uczciwie, zgodnie z prawem): „Wiele gospodarstw
uprawia tradycyjnie i blisko natury, a jedzenie nie jedzie do Ciebie przez pół Polski. Określenie
«ekologiczny» przysługuje jednak tylko produktom z certyfikatem. Jeśli sprzedający go ma, napisze to
w ofercie. Możesz też zapytać go na czacie.”

---

## 5. LP dla kupujących `/kupuj`

**Odbiorca:** rodzic z miasta, domowy przetwórca, świadomy kupujący, w sezonie XI–XII także kupujący prezent.
**Ruch:** Facebook i Instagram (posty, grupy, reklamy lokalne), PR, wyszukiwarka („samozbiory wielkopolska”, „od rolnika poznań”).
**Jedno zadanie:** wyszukanie ofert w okolicy.

| # | Sekcja | Zawartość | CTA |
|---|---|---|---|
| 1 | **Hero** | nadtytuł „Dla kupujących” · H1 · podtytuł · wyszukiwarka lokalizacji · mikrocopy „Przeglądasz bez zakładania konta” | **Pokaż, co jest w okolicy** |
| 2 | **Jak kupujesz** | 4 kroki: *Znajdź* (mapa, promień, cena widoczna od razu) → *Zarezerwuj* (ilość; sprzedający potwierdza) → *Przyjedź* („Wyznacz trasę”) → *Pokaż kod QR i zapłać do ręki* (gotówka/BLIK) | — |
| 3 | **Zbierz sam** | samozbiór jako rodzinna wycieczka: taniej, najświeżej, dzieci widzą, skąd jest jedzenie. Kalendarz sezonów (moduł jak w `/`), mini-poradnik „Co zabrać na samozbiór” (pojemniki, ubranie, gotówka/BLIK) | „Zobacz samozbiory i wydarzenia” |
| 4 | **Na zapas** | skrzynki jabłek, worek ziemniaków, 15 kg ogórków do kiszenia; „zarezerwuj ilość, odbierz w sobotę” | „Szukaj skrzynek i worków” → katalog z filtrem |
| 5 | **Na prezent** *(sezonowo XI–XII)* | miody, sery zagrodowe, słoiki i przetwory od lokalnych wytwórców; kosz złożony u kilku sprzedających z okolicy (**bez alkoholu**) | „Miody, sery i słoiki w okolicy” |
| 6 | **Zaufanie** | *Opinie tylko po potwierdzonej rezerwacji* · profil gospodarstwa z mapą pola i opiniami · zgłoś nadużycie · **bez telefonów** (rozmawiasz na czacie) | — |
| 7 | **Uczciwa cena** | „Płacisz sprzedającemu do ręki. Nie bierzemy prowizji.” + fakt o skupie (źródło) | — |
| 8 | **FAQ** | Czy muszę mieć konto? (przeglądanie nie; rezerwacja tak) · Co jeśli towaru zabraknie? · Jak daleko szukać? · Czy to bezpieczne? · Czy produkty są ekologiczne? · Czy jest dostawa? (nie, odbiór osobisty i to jest zaleta) | — |
| 9 | **Finał** | powtórzenie wyszukiwarki + link „Sprzedajesz? →” | **Pokaż, co jest w okolicy** |

**Copy, hero:**
- H1 **A:** „Kupuj od rolnika. *Nie jedź w ciemno.*” (VOC: „Człowiek z miasta nie pojedzie w ciemno”; trafia w główną obawę)
- H1 **B:** „Co dziś *dojrzało* w Twojej okolicy?”
- H1 **C:** „Truskawki z krzaka, miód od pszczelarza, ser od gospodyni, *tuż obok*.”
- Podtytuł: „Sprawdzasz cenę, ilość i sposób odbioru, zanim wsiądziesz do auta. Rezerwujesz,
  sprzedający potwierdza, a na miejscu pokazujesz kod QR.”
- **Rekomendacja:** H1 A dla ruchu z reklam i Facebooka (konkretna korzyść). Wariant B do testu, gdy ruch będzie mierzalny.

---

## 6. LP dla sprzedających `/sprzedawaj`

**Odbiorca:** trzy grupy z różnymi motywacjami. Jedna strona z **przełącznikiem grupy**
(Mantine `SegmentedControl`) zamiast trzech osobnych stron: łatwiej ją utrzymać, a kampanie dostają
dopasowany przekaz przez parametr `?dla=gospodarstwo|wytworca|ogrodek`. Prerender powstaje dla
wariantu domyślnego, a pozostałe są wyborem klienta (bez osobnych URL-i w sitemapie).
**Ruch:** WODR i izby rolnicze, ulotki z kodem QR, grupy rolnicze i działkowe na Facebooku,
media rolnicze, poczta pantoflowa.
**Jedno zadanie:** rejestracja jako sprzedający → pierwsza oferta.

| # | Sekcja | Zawartość | CTA |
|---|---|---|---|
| 1 | **Hero** (zależny od grupy) | przełącznik grupy · nadtytuł · H1 · podtytuł · 3 punkty korzyści | **Wystaw pierwszą ofertę za darmo** → `/rejestracja?rola=sprzedajacy&dla=…` · drugorzędne: „Pomóż mi zacząć” |
| 3 | **Problem** (dla gospodarstw) | skup vs sklep (jabłka, ziemniaki; źródła) · „Ty ustalasz cenę” | — |
| 4 | **Jak to działa** | 4 kroki: *Konto* (e-mail, bez telefonu) → *Pinezka na polu* → *Oferta* (zdjęcie, cena, ilość, odbiór lub samozbiór; szkic i podgląd) → *Rezerwacje* (potwierdzasz Ty; odbiór kodem QR) | — |
| 5 | **Co zyskujesz** | Twoja cena · 0 zł i 0% prowizji · płatność do ręki · klienci z okolicy · opinie budują renomę · samozbiory i dni otwarte · bez telefonu (RODO) · oferta sama się zamyka po 7/14/30 dniach lub po wyprzedaniu | — |
| 6 | **Dla kogo** | 3 karty grup (jak przełącznik), każda z przykładami: *jabłka, ziemniaki, truskawki, samozbiory* · *miody, sery, przetwory, soki* · *papierówki, maliny, cukinie: oddaj lub sprzedaj* | przełącza wariant |
| 7 | **Czy mogę legalnie sprzedawać?** | krótki przewodnik dla każdej grupy z linkami do źródeł urzędowych (GIW, sanepid, gov.pl) i dopiskiem „to nie porada prawna”: płody nieprzetworzone · RHD (zwolnienie z PIT do 100 tys. zł/rok, rejestracja PIW lub sanepid) · ogródki (świeże plony z własnego ogrodu) · **czego nie można: wino, nalewki, alkohol** · ROD: oddaj lub wymień | „Pobierz przewodnik PDF” *(faza 2, lead magnet)* |
| 8 | **Obiekcje (FAQ)** | Ile to kosztuje? · Nie znam się na internecie · Co jeśli klient nie przyjedzie? · Czy muszę mieć firmę albo kasę fiskalną? · Czy mogę sprzedawać wino lub nalewki? (nie, z wyjaśnieniem) · Mam działkę w ROD, czy mogę? · Jak działa odbiór z kodem QR? | — |
| 9 | **Pomożemy Ci zacząć** | „Wolisz z kimś? Napisz lub zadzwoń, wystawimy pierwszą ofertę razem.” (kontakt zespołu: **do decyzji autora**) | „Pomóż mi zacząć” |
| 10 | **Finał** | powtórzenie CTA + link „Szukasz świeżych? →” | **Wystaw pierwszą ofertę za darmo** |

**Copy, hero według grupy:**

| Grupa | Nadtytuł | H1 | Podtytuł |
|---|---|---|---|
| `gospodarstwo` (domyślna) | Dla rolników i sadowników | „Sprzedawaj sąsiadom, *nie skupowi*.” | „Skup płaci ok. 60 gr za kilogram jabłek, a sklep bierze 3,99 zł. Na Zielonej Miedzy ustalasz własną cenę, a klienci z okolicy przyjeżdżają po odbiór albo sami zbierają.” |
| `wytworca` | Dla pszczelarzy, serowarów i gospodyń | „Twoja półka w okolicy, *przez cały rok*.” | „Miody, sery, przetwory i soki, nie tylko od jarmarku do jarmarku. Klienci znajdą Cię na mapie i zarezerwują słoik, zanim przyjadą.” |
| `ogrodek` | Dla działkowców i ogródków | „Masz nadwyżki? *Niech się nie zmarnują.*” | „Papierówki, maliny, cukinie: oddaj sąsiadom albo sprzedaj za symboliczną kwotę. Bez stania na targu i bez podawania numeru telefonu.” |

Alternatywy H1 dla gospodarstw: „Twoja cena. *Twoi sąsiedzi.*” · „Zamiast 60 groszy w skupie: *Twoja cena*.”
**Uwaga:** wariant `ogrodek` z „oddaj za darmo” wymaga zmiany produktu (P1). Do tego czasu copy brzmi „sprzedaj za symboliczną kwotę”.

---

## 7. Wspólne elementy, wygląd, technika

### 7.1 Wygląd (brand + proces design-taste-frontend)
- **Marka bez zmian:** papier `#F4EFE3`, las `#21402C`, pomidor `#D9482B` (wyłącznie CTA), miód `#E0A219`,
  mech `#6F8C5A`; Fraunces (nagłówki z *kursywą*) + Hanken Grotesk; ziarno papieru, miękkie plamy
  światła, zaokrąglenia 10–40 px. Wzorce sekcji z `theme/*.html`.
- **Logo:** napis „Zielona Miedza” w Fraunces. Znak (leśny „blob” z kwiatkiem) zostaje na start;
  ewentualny nowy znak (np. miedza i dwa pola) później.
- **Proces design-taste-frontend:** korzystam z jego pętli „zbuduj, obejrzyj w prawdziwej
  przeglądarce, popraw” (inspektor i zrzuty ekranu na desktopie, tablecie i telefonie), z przewodnika
  po zdjęciach i krytyki. **Reguły marki mają pierwszeństwo:** skill domyślnie wycina nadtytuły, a my
  świadomie je zostawiamy, bo to element identyfikacji.
- **Zdjęcia:**
  - na start prawdziwe zdjęcia z `backend/db/seed-assets/` oraz zdjęcia z domeny publicznej lub CC
    (Wikimedia, Openverse) z podpisem autora;
  - **żadnych stocków udających konkretnych rolników**;
  - w sezonie: sesja w gospodarstwach z pilota (plan, dokument 04).
- **Mobile-first:** większość ruchu przyjdzie z Facebooka na telefonie. Wyszukiwarka i CTA w hero mieszczą się na pierwszym ekranie 360 × 740.

### 7.2 Komponenty (React + Mantine; konwencje z CLAUDE.md)
- **Strony:**
  - `pages/Landing/HomeLanding.tsx`, `BuyersLanding.tsx`, `SellersLanding.tsx`: tylko widok;
  - logika w hookach `useLandingOffers` (pasek ofert + próg), `useUpcomingEvents`, `useSellerSegment` (parametr `?dla=`), `useSeasonCalendar`.
- **Sekcje współdzielone:** `LandingHero`, `HowItWorks`, `PickupModes`, `PersonaCards`, `TrustPoints`, `MarketFacts` (fakty + źródła), `SeasonCalendar`, `LandingFaq` (Accordion), `FinalCta`, `SiteFooter`.
- **i18n:** klucze główne `landing.home.*`, `landing.buyers.*`, `landing.sellers.*`, `landing.common.*` w `core/locale/locale.ts`. **Nazwa marki w jednym kluczu** (`brand.name`, `brand.tagline`).
- **Modale** (np. „Pomóż mi zacząć”) używają `forestModalHeaderStyles`.
- **Strony ładowane leniwie** (`lazy()`), żeby gość z LP nie pobierał edytora Tiptap, wykresów ani panelu admina (dziś 2,1 MB JS).

### 7.3 SEO, udostępnianie i AI
| Strona | `<title>` (≤ 60 zn.) | Meta description (≤ 155 zn.) |
|---|---|---|
| `/` | Zielona Miedza: świeże od rolników i sąsiadów z okolicy | Owoce, warzywa, miody, sery i słoiki od rolników i sąsiadów z ogródkiem. Zbierz sam albo odbierz gotowe. Sprawdź, co jest blisko. |
| `/kupuj` | Kupuj od rolnika w okolicy, samozbiory i odbiór · Zielona Miedza | Zobacz ceny i dostępność przed wyjazdem. Zarezerwuj, odbierz z kodem QR albo zbierz sam. Bez konta do przeglądania, płacisz do ręki. |
| `/sprzedawaj` | Sprzedawaj bez pośredników, za darmo · Zielona Miedza | Rolnicy, pszczelarze, serowarzy i działkowcy: wystaw ofertę za darmo, ustal swoją cenę, klienci z okolicy przyjadą po odbiór. 0% prowizji. |

- **Open Graph i Twitter:** każdy LP ma własny obrazek 1200 × 630 (zdjęcie, nazwa marki, hasło), `og:locale=pl_PL`, canonical.
- **Dane strukturalne:** `Organization` + `WebSite` (z `SearchAction` do `/oferty?q=`) na `/`; `FAQPage` na wszystkich LP; `BreadcrumbList`.
- **Prerender:** LP renderowane do statycznego HTML w czasie budowania (Vite SSR + `renderToString`
  z MantineProvider, potem hydratacja). Google, Facebook i boty AI (GPTBot i inne, które nie
  uruchamiają JS) widzą pełną treść. Działa na dowolnym hostingu statycznym.
- **robots.txt** (z dostępem dla GPTBot, PerplexityBot, ClaudeBot i Google-Extended) oraz **sitemap.xml**
  w `frontend/public/`. Dziś te adresy zwracają stronę aplikacji z kodem 200 (soft-404).
- **Favicon** marki zamiast domyślnego logo Vite.

### 7.4 Pomiar
- Lekka funkcja `track(event, props)` w `core/analytics/` (narzędzie: **do decyzji autora**, patrz 9).
- Zdarzenia: `lp_view` (strona, `dla`, `utm_*`), `lp_search` (promień, czy GPS), `lp_cta_click` (sekcja, cel), `register_start` / `register_complete` (rola, źródło), `first_offer_published`, `reservation_created`, `event_join`.
- **Konwencja UTM:**
  - `utm_source`: facebook | ulotka | wodr | prasa | google | newsletter;
  - `utm_medium`: social | qr | referral | cpc | email;
  - `utm_campaign`: np. `samozbiory-2027`, `kosze-swieta-2026`.
- Na każdej ulotce kod QR z UTM.

### 7.5 Dostępność i wydajność
- **WCAG 2.2 AA:**
  - kontrast (pomidor na papierze sprawdzony dla tekstu przycisków);
  - widoczny focus;
  - teksty alternatywne zdjęć, których dziś brakuje (`alt=""` w kartach ofert);
  - nagłówki w logicznej kolejności;
  - FAQ obsługiwane klawiaturą.
- **Budżet:** LCP < 2,5 s na 4G, JS strony LP < 200 kB gzip, zdjęcia WebP/AVIF z `srcset`, fonty z `display=swap` i preload.

---

## 8. Warunki startu promocji (poza samymi stronami)

Landing page bez tych rzeczy zmarnuje ruch. Dzielę je według tego, **przed czym** muszą być gotowe:

### P0: przed pierwszym publicznym linkiem
| # | Zadanie | Rodzaj | Kto |
|---|---|---|---|
| P0.1 | Usunąć zmyślone liczby z ekranu logowania (`locale.ts:37-38`) | kod | ja |
| P0.2 | **Rebranding UI** na „Zielona Miedza” (locale, `Logo`, `<title>`, maile, stopka) | kod | ja |
| P0.3 | Regulamin, Polityka prywatności i Kontakt: strony i linki (dziś `href="#"`) | kod + **treść prawna** | ja (strony) + **prawnik** (treść); mogę przygotować projekt do weryfikacji |
| P0.4 | Meta i OG dla LP i stron publicznych; robots.txt, sitemap.xml, favicon | kod | ja |
| P0.5 | Rejestracja z parametru URL (`?rola=sprzedajacy`) oraz powrót do oferty po logowaniu i weryfikacji; domyślna rola zależna od kontekstu | kod | ja |
| P0.6 | Analityka bez ciasteczek (np. Umami lub Plausible) | kod + konto | ja + **decyzja autora** |
| P0.7 | Kafelki mapy i geokodowanie od dostawcy z licencją produkcyjną (MapTiler lub Stadia; `docs/mapa-openstreetmap-ograniczenia.md`) | kod + klucz API | ja + **konto autora** |
| P0.8 | OG dla `/oferta/:id` i `/gospodarstwo/:slug` (zdjęcie i cena przy udostępnieniu na FB). Wymaga wstrzyknięcia meta po stronie serwera, więc zależy od hostingu produkcyjnego | kod + hosting | ja + **decyzja autora** |

### P1: przed kampanią do sprzedających (XI 2026 – I 2027)
- Role „**Sprzedaję lub oddaję**” i „**Kupuję**” zamiast „Rolnik” i „Klient”.
- Kategorie: sery, przetwory i słoiki, soki i napoje bezalkoholowe, z ogródka.
- Jednostki **l / ml** w `package_unit`.
- Opcja „**za darmo / oddam**” z etykietą „Z ogródka”; dziś cena musi być > 0 (`schemas.ts:125,155`).
- Onboarding: checklista „lokalizacja → pierwsza oferta”.
- Mail „Twoja oferta wygasa jutro, przedłużyć?”.
- Przycisk „Udostępnij”, plakat A4 z kodem QR do powieszenia przy bramie gospodarstwa.

### P2: przed sezonem samozbiorów (IV–V 2027)
- Alerty „nowe w okolicy” i powiadomienia mailowe z czatu.
- Prośba o opinię po odbiorze.
- Strony programmatic SEO `/samozbiory/*` z progiem ≥ 3 oferty.
- Schema `Event` i `Product/Offer`.
- PWA (ikona na ekranie telefonu).
- Reputacja kupujących (ochrona przed tym, że klient nie przyjedzie).

---

## 9. Decyzje do podjęcia przez autora

1. **Akceptacja specyfikacji** albo uwagi do sekcji 4–6 (treść, kolejność, warianty H1).
2. **Strona główna:** wariant A (LP na `/`, katalog na `/oferty`) czy B (katalog zostaje na `/`).
3. **Zakres kroku 3:**
   - (a) 3 LP + kodowe zadania P0 (P0.1, P0.2, P0.4, P0.5 i strony P0.3 z projektem treści), albo
   - (b) jak (a) + P1, albo
   - (c) same 3 LP.
4. **Analityka:** Umami (open-source, bez ciasteczek), Plausible (płatne, EU) czy GA4 (wymaga banera zgód).
5. **„Pomóż mi zacząć”:** jaki kontakt podajemy (e-mail zespołu, telefon?).
6. **Program „Gospodarstwo założycielskie”** (pierwsze 50): tak czy nie.

---

## 10. Wdrożenie (18.10.2026): stan

**Zrobione (krok 3):**
- **Strony:** `/o-nas` (LP zbiorczy), `/kupuj`, `/sprzedawaj` (`?dla=gospodarstwo|wytworca|ogrodek`) oraz
  `/regulamin`, `/prywatnosc`, `/kontakt` (projekty treści **do weryfikacji prawnika**).
  Kod w `frontend/src/pages/Landing/`.
- **Kierunek wizualny:** skill `design-taste-frontend`, kierunek „jeden motyw” (seed 843092428), z kolorami
  i fontami marki (`--keep palette,type`).
  - Motyw: **miedza**. Zdjęcia przycięte jak działki ze ściętym bokiem, wzdłuż którego biegnie zielony
    pas; pas dzieli dwa pola (kupujący i sprzedający); przyciski i punktory w kształcie paska; stopka
    „Zielona ▱ Miedza”.
  - „Żywe” elementy:
    - selektor „Co teraz dojrzewa” (domyślnie bieżący miesiąc);
    - wyszukiwarka okolicy (miejscowość lub GPS, prowadzi do katalogu z promieniem 25 km);
    - kalkulator „Skup czy sąsiad?” z ceną skupu ze źródłem;
    - tablica prawdziwych ofert z API.
- **Zdjęcia:** 13 z otwartych zbiorów (CC0, CC BY, CC BY-SA, domena publiczna), z podpisami na każdej
  stronie. Rejestr: `frontend/src/pages/Landing/logic/images.ts`.
- **SEO i udostępnianie:**
  - prerender do statycznego HTML (`frontend/scripts/prerender.mjs`, w `npm run build`);
  - meta, canonical, Open Graph (obrazki 1200×630 w `public/landing/og/`), JSON-LD (Organization,
    WebSite z SearchAction, FAQPage);
  - `robots.txt` (z dostępem dla botów AI) i `sitemap.xml`.
- **Pomiar:** `core/analytics/track.ts` ze zdarzeniami `lp_view` (z UTM), `lp_search`,
  `lp_cta_click`, `lp_season_select`, `lp_segment_select`, `lp_calculator_use`, `lp_help_click`.
  Bez narzędzia: adapter do dopięcia.
- **Kontrola:**
  - inspektor skilla: **0 FAIL** na wszystkich trzech stronach, przy szerokościach 1440, 768 i 390 px;
  - testy: 142/142 (w tym 15 nowych);
  - ESLint i TypeScript bez błędów.

**Odstępstwa od specyfikacji (świadome):**
- Nagłówki skrócone do dwóch linii przy każdej szerokości:
  - „Świeże *zza miedzy*.”,
  - „Nie jedź *w ciemno*.”,
  - „Sąsiadom, *nie skupowi*.”, „Twoja półka *w okolicy*.”, „Nic się *nie zmarnuje*.”,
  - „Czy to legalne?”.
- Bez nadtytułów (reguła skilla). Hasło marki stoi w stopce i na obrazkach OG.
- Wyłączone reguły inspektora, bo wymaga ich marka: kremowe tło z ceglastym akcentem
  (`palette-claude`, `palette-cream`) oraz kursywa w nagłówku (`mixed-font-headline`).
- Brak wideo (ostrzeżenie `no-footage`). Na wsi mobilny internet bywa słaby, a „ruchomy obraz” daje
  powolny dryf zdjęcia w hero.

**Do zrobienia przed publicznym startem (poza zakresem kroku 3):**
1. Kupić domeny i podmienić **adres kontaktowy** (`landing.brand.contactEmail`, dziś
   `kontakt@zielonamiedza.pl` na niekupionej domenie).
2. **Prawnik:** treść regulaminu i polityki prywatności (miejsca „[do uzupełnienia]”), znak towarowy.
3. **Serwer produkcyjny:** reguła `try_files $uri $uri.html $uri/index.html /index.html;` (inaczej
   `/o-nas` dostanie ogólny index aplikacji zamiast prerenderu).
4. Istniejąca aplikacja (świadomie nieruszana):
   - zmyślone liczby na logowaniu;
   - dostawca kafelków mapy;
   - rebranding UI na Zieloną Miedzę (dziś przejście z landingu do katalogu pokazuje inną nazwę);
   - podział głównej paczki JS (650 kB gzip).
5. Zdjęcia z gospodarstw pilota (zastąpią zdjęcia z otwartych zbiorów).

### 10b. Wdrożenie — druga wersja (18.10.2026)
- Landingi przebudowane w języku aplikacji (`frontend/src/pages/Landing/`): wyszukiwarka = ten sam `HeroSearchBar` co katalog,
  oferty na `/kupuj` = ta sama `OfferCard` i siatka co katalog, karty/panele/pigułki jak na stronie oferty.
- Nagłówek: `components/Layout/Layout.tsx` (menu „O nas ▾”, burger + szuflada z nagłówkiem `forestModalHeaderStyles`),
  stopka: `components/Footer/Footer.tsx` (linki).
- Hero: wideo „Strawberries by Mikani” (CC BY-SA 4.0, 1,2 MB, `public/landing/video/`) + kolaż z paralaksą; FAQ i przepisy
  na natywnym `<details>` (treść w prerenderowanym HTML — akordeon Mantine ukrywał ją w SSR).
- Zdjęcia: 16 z wolnych licencji po obróbce „HDR” (CLAHE + nasycenie) — `logic/images.ts`, podpisy na stronach.
- Kontrola: inspektor skilla — `/o-nas` i `/sprzedawaj` 0 FAIL; `/kupuj` zgłasza drobny tekst istniejącej `OfferCard`
  (świadomie 1:1 z katalogiem). Wyłączone reguły = język aplikacji (nadtytuły, cienie, linie, karty, emoji wyszukiwarki,
  poświata). Testy 144/144, ESLint i TS czyste.
- Odstępstwa od stylu strony głównej (dla dostępności): nadtytuły 13 px zamiast 11,5 px i ciemniejszy mech; przyciski
  na landingach w ciemniejszych odcieniach (`forest.9`, `tomato.7`) dla kontrastu ≥ 4,5:1.
- Do decyzji później: kontrast przycisku „Moje konto” i „Szukaj” w istniejącym UI (3,5:1 i 4,3:1), obrazki OG
  do przegenerowania przy rebrandingu (dziś „Prosto z Pola”).
