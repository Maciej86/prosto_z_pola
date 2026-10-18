# 01 · Analiza marketingowo-sprzedażowa — Prosto z Pola

**Data:** 2026-10-18 · **Status:** do akceptacji autora
**Źródła:** audyt kodu (repo, 18.10.2026), research rynku i konkurencji, research SEO/PR/kanałów
(z linkami poniżej). Kluczowe fakty o konkurencji i nazwie marki sprawdzone dodatkowo u źródła.
Wspólny kontekst produktu dla skilli: [`.agents/product-marketing.md`](../../.agents/product-marketing.md).

Oznaczenia: **[pewne]** — oficjalne lub kilka zgodnych źródeł · **[słabe]** — pojedyncze źródło ·
**[szacunek]** — ocena jakościowa · **[prawnik]** — wymaga konsultacji prawnej · **[brak danych]**.

---

## 0. Najważniejsze w 60 sekund

1. **Popyt jest, tylko nie spotyka się z podażą.** 76% Polaków chce kupować od rolnika, a **23% chce,
   ale nie wie, gdzie** (Instytut Grunt, III 2026). Skupy płacą ok. 60 gr/kg za jabłka przemysłowe przy
   ~3,99 zł/kg w sklepie. W krótkich łańcuchach dostaw jest ok. 3% gospodarstw w PL wobec ok. 15% w UE.
   Problem jest prawdziwy i dobrze udokumentowany.
2. **⚠️ Ryzyko nr 1 to nazwa.** **prostozpola.net** działa pod marką „Prosto z Pola” i robi niemal to
   samo (mapa rolników i producentów, ogłoszenia, FB/IG @prostozpola_net, domena z XII 2025).
   „Prosto z Pola” to na szczęście **nazwa robocza**, więc rekomendacja brzmi: nowa nazwa przed
   startem. Propozycje bez polskich znaków i z wolnymi domenami są w [02](02-nazwa-marki.md)
   (★ **Targ Obok**). Znaki towarowe w UPRP i EUIPO trzeba sprawdzić przed promocją **[prawnik]**.
3. **Mamy realne wyróżniki** wobec FoodFarmera i RolnikHandluje.pl: aktualne oferty zamiast listy
   gospodarstw, **samozbiory** (w PL nie ma ogólnopolskiej mapy samozbiorów), **rezerwacja z odbiorem
   na kod QR**, **opinie tylko po potwierdzonej rezerwacji**, wydarzenia, 0 zł, bez instalowania aplikacji.
4. **Produkt nie jest gotowy na promocję** i to nie z powodu funkcji, tylko „infrastruktury wzrostu”:
   - brak meta i OG, więc link na Facebooku wyświetla się bez zdjęcia i ceny;
   - zero analityki;
   - **zmyślone liczby** na ekranie logowania („1 240 ofert”, „38% taniej”) przy 4 realnych ofertach;
   - martwe linki do Regulaminu i Polityki prywatności;
   - kafelki mapy OSM niedozwolone przy ruchu produkcyjnym;
   - rejestracja gubi ofertę i domyślnie wybiera rolę „Rolnik”.
5. **Poszerzenie podaży** (wytwórcy: sery, miody, słoiki, oraz ogródki z nadwyżkami) **rozwiązuje
   problem pustej mapy** i wydłuża sezon do 12 miesięcy. Wymaga jednak drobnych zmian produktu
   (kategorie, litry, opcja „za darmo”, nazwy ról) oraz **wyłączenia wina i alkoholu** z promocji.
6. **Najlepszy klin wejścia:** Wielkopolska (pilot: powiat nowotomyski → Poznań) i **samozbiory**.
   Jedyny wyspecjalizowany konkurent w SEO (myzbieramy.pl) nie ma mapy ani rezerwacji, a fraza
   „samozbiory” rośnie od 2024. Do tego **słoiki, miody i sery na święta** jako start w listopadzie
   i grudniu.

---

## 1. Rynek

### 1.1 Skala i problem podaży
- **Gospodarstwa:** ponad 1,2 mln w 2023, średnio 11,9 ha ([GUS „Rolnictwo w 2023”](https://stat.gov.pl/files/gfx/portalinformacyjny/pl/defaultaktualnosci/5507/3/21/1/rolnictwo_w_2023_roku.pdf)); 1 236 890 rolników z wnioskami ([ARiMR](https://www.gov.pl/web/arimr/srednia-powierzchnia-gruntow-rolnych-w-gospodarstwie-w-2023-roku)) **[pewne]**.
- **Krótkie łańcuchy dostaw:** ok. 3% gospodarstw w PL wobec ok. 15% w UE (Instytut Grunt, [farmer.pl 4.07.2026](https://www.farmer.pl/produkcja-roslinna/polacy-chca-kupowac-zywnosc-od-rolnikow-na-przeszkodzie-stoi-jeden-problem,179849.html)).
- **Sprzedaż bezpośrednia rośnie:**
  - RHD produktów roślinnych (sanepid): 1 524 podmioty w 2020, **4 698 w X 2025** ([PAP/dlahandlu](https://www.dlahandlu.pl/raporty-i-analizy/zakupy-u-rolnika-rosna-w-sile-maja-byc-wyzsze-limity-i-sprzedaz-w-calej-polsce,169110.html)) **[pewne]**;
  - podmioty pod nadzorem weterynarii: z ok. 17 tys. w 2024 do **ponad 21 tys.** ([farmer.pl 12.02.2026](https://www.farmer.pl/prawo/przepisy-i-regulacje/sprzedaz-bezposrednia-przyspiesza-resort-pokazal-nowe-dane,172732.html)).
- **Wytwórcy:**
  - **ok. 19 tys. kół gospodyń wiejskich** (KGW) z ponad 527 tys. członkiń i członków, stan na 31.12.2025 ([MRiRW, interpelacja](https://api.sejm.gov.pl/sejm/term10/interpellations/attachment/ATTDR6KBJ/i14788-o1.pdf));
  - 324 producentów wina i 724 plantatorów winorośli, dane z IX 2025 ([bankier](https://www.bankier.pl/wiadomosc/Coraz-wiecej-producentow-wina-w-Polsce-Plantatorow-winorosli-takze-8948295.html));
  - 690 gospodarstw RHD z przetwórstwem mleka, dane z 2020 **[słabe, stare]**.
- **Ogródki:** **4 564 ogrody działkowe (ROD) i 899 967 działek** (PZD, 31.12.2025, [gazetaprawna](https://www.gazetaprawna.pl/biznes/finanse-i-gospodarka/artykuly/10741097,dzialki-rod-bija-rekordy-cen-w-ciagu-trzech-lat-wzrosly-az-o-30-proc.html)). Ogrody przydomowe: **[brak danych]**.

### 1.2 Cena w skupie a cena w sklepie (paliwo do komunikacji i PR)
| Produkt | Skup / hurt | Detal |
|---|---|---|
| Jabłka przemysłowe | ok. 0,60 zł/kg w skupach, 0,63–0,71 zł/kg w przetwórniach (poł. X 2026) ([sad24](https://www.sad24.pl/sady/koniec-wspolnego-frontu-niskich-cen-pierwsze-przetwornie-podnosza-stawki-za-jablka-przemyslowe-2692945)) | — |
| Jabłka deserowe | hurt ~1,45–1,53 zł/kg (X 2026) ([sadyogrody](https://www.sadyogrody.pl/handel_i_dystrybucja/106/aktualne_ceny_jablek_jak_wyglada_rynek_na_poczatku_pazdziernika,54988.html)) | mediana gazetek 3,99 zł/kg ([tanszykoszyk](https://tanszykoszyk.pl/cena/jablka)) |
| Ziemniaki 2025 | 15–20 gr/kg ([TPR](https://www.tygodnik-rolniczy.pl/wiadomosci-rolnicze/komenatrze-rolnikow/ziemniaki-po-15-groszy-i-nikt-ich-nie-chce-rolnicy-moze-zawieziemy-je-ministrowi-2648263)) | 2,49 zł/kg (XI 2025) ([dlahandlu](https://www.dlahandlu.pl/raporty-i-analizy/ziemniaki-kosztuja-w-skupie-5-groszy-w-sklepie-2-zl-skad-ta-roznica,164057.html)) |
| Truskawki VI 2026 | Bronisze 5–20 zł/kg ([sadownictwo](https://www.sadownictwo.com.pl/ceny-truskawek-na-rynkach-hurtowych-17-czerwca-2026-roku)) | samozbiór 10–17 zł/kg |
| Miód (XII 2025) | skup 16–19 zł/kg (wielokwiatowy/lipowy) ([Pasieka24](https://pasieka24.pl/index.php/pl-pl/pasieka-czasopismo-dla-pszczelarzy/274-pasieka-1-2026/4667-61-ceny-sprzedazy-i-skupu-produktow-pszczelich-stan-na-3-12-2025)) | ~35 zł/kg **[słabe]** |

> **Uwaga do copy:** hasło „taniej niż w sklepie” jest ryzykowne. Samozbiór po 17 zł/kg zebrał
> krytykę („trochę za drogo sobie liczysz, w dodatku trzeba samemu zbierać”). Komunikujemy
> **uczciwą cenę, świeżość i przeżycie**, a rolnikom podpowiadamy ceny poniżej detalu.

### 1.3 Konsumenci
- **Instytut Grunt** (III 2026, n=1000, [dlahandlu](https://www.dlahandlu.pl/raporty-i-analizy/nie-dyskonty-a-bazary-polacy-chca-lokalnej-zywnosci-i-doplaca-za-jakosc,172385.html)):
  - 76% chce kupować od rolnika, a 17% robi to co tydzień;
  - **23% chce, ale nie wie, gdzie albo nie ma możliwości**;
  - 78% dopłaci za jakość;
  - bardzo wysokie zaufanie do targowisk deklaruje 32%, do dyskontów 8%.
- **CBOS 2025:** 79% stara się kupować przede wszystkim polską żywność ([CBOS](https://cbos.pl/PL/publikacje/raporty/open_file.php?id=7057)).
- **Paliwo +36,1% r/r** (GUS, IX 2026, [analizy.pl](https://www.analizy.pl/puls-rynku/40837/inflacja-w-polsce-wrzesien-2026-drugi-odczyt)). Jazda w ciemno boli, więc **filtr odległości i rezerwacja to realne korzyści**.
- **Marnowanie żywności:** 4,84 mln t rocznie, z czego 60% w gospodarstwach domowych (PROM, [PAP](https://www.pap.pl/aktualnosci/news,997745,polacy-w-ciagu-roku-marnuja-niemal-piec-milionow-ton-zywnosci.html)); przeciętne gospodarstwo domowe wyrzuca ok. 165 kg rocznie (IOŚ-PIB, III 2026). To paliwo dla segmentu „ogródki” i PR.

**Głos rynku (VOC, dosłownie):**
- „Rolnikom proponuje się 10–20 groszy za kilogram warzyw, a w miastach płacicie za nie 3–4 złote” ([topagrar, protest IV 2026](https://www.topagrar.pl/articles/polityka-rolna/protest-rolnikow-w-piotrkowie-10-20-gr-kg-warzyw-i-ziemniakow-to-jest-ponizej-godnosci-rolnika-2669038))
- „Zebraliśmy ziemniaki jadalne z 5 ha, a nie sprzedaliśmy nawet jednego worka” (rolnik z Mazowsza, TPR)
- „Człowiek z miasta nie pojedzie w ciemno” (twórca powarzywa.pl, [TPR IV 2026](https://www.tygodnik-rolniczy.pl/wiadomosci-rolnicze/rolnictwo-w-polsce/nowa-mapa-rolnikow-w-polsce-tak-sprzedasz-plony-bez-posrednikow-2668405))
- „Zweryfikowanie, czy rzeczywiście z tej wsi pochodzą, było dużym problemem” (twórca FoodFarmera, [Klub Jagielloński 2024](https://klubjagiellonski.pl/2024/07/27/fit-farmer-stworzylismy-aplikacje-ktora-pozwala-kupic-swieze-produkty-prosto-od-rolnika/))
- „Wspieram absolutnie wszystko, co skraca odległość od «producenta» do konsumenta” ([Wykop XII 2025](https://wykop.pl/link/7849183/ziemniakomat-na-slasku-robi-furore-sprzedaje-kartofle-wprost-od-gospodarza))

### 1.4 Prawo: co wolno komunikować
| Temat | Stan | Wniosek dla komunikacji |
|---|---|---|
| Płody nieprzetworzone od rolnika | poza PIT; ryczałtowiec zwolniony z VAT; kasa fiskalna po przekroczeniu 20 tys. zł sprzedaży osobom prywatnym; wpis produkcji pierwotnej w sanepidzie **[pewne]** | „Sprzedajesz własne płody — to nadal Twoja działalność rolnicza” (z linkiem do źródeł, bez porady prawnej) |
| RHD (przetwory z własnych surowców) | **do 100 000 zł/rok zwolnione z PIT** ([GIW](https://www.wetgiw.gov.pl/handel-eksport-import/rolniczy-handel-detaliczny)); zwierzęce → PIW (30 dni przed), roślinne → sanepid (14 dni przed) **[pewne]**; MRiRW zapowiada wyższe limity i zniesienie barier terytorialnych (status X 2026 **[brak danych]**) | Lead magnet „Jak legalnie sprzedawać przetwory — krok po kroku” |
| KGW | mogą prowadzić działalność zarobkową; sprzedaż żywności wymaga wpisu w sanepidzie **[pewne]**; ryzyko uznania za działalność gospodarczą **[prawnik]** | Partnerstwo z KGW tylko z jasną informacją o wymogach |
| **Wino i alkohol** | **zakaz reklamy i promocji alkoholu poza piwem** (art. 13¹ ustawy o wychowaniu w trzeźwości; kary 10–500 tys. zł) **[pewne]**; ogłoszenie z winem może zostać uznane za promocję **[prawnik]**; w Sejmie trwają prace nad całkowitym zakazem, także dla piwa (X 2026, **[brak danych]** o finale); nalewki domowe nielegalne w sprzedaży bez akcyzy **[pewne]** | **Wino i alkohol wyłączone z promocji, reklam, social mediów i grafik.** Winnice najwyżej jako enoturystyka i wydarzenia, po opinii prawnej |
| Ogródki przydomowe | świeże plony z własnej uprawy co do zasady poza PIT ([pit.pl](https://www.pit.pl/?p=22440)) **[prawnik]** | „Podziel się nadwyżkami” |
| Działki ROD | ustawa o ROD: działka służy potrzebom działkowca i jego rodziny; regulaminy ROD bywają restrykcyjne **[prawnik]** | Dla działkowców komunikujemy **„oddam / wymienię”**, nie „sprzedam” |

---

## 2. Konkurencja

| | **Prosto z Pola** (my) | **FoodFarmer** | **RolnikHandluje.pl** | **prostozpola.net** ⚠️ | **myzbieramy.pl** | Grupy FB / OLX / Allegro Lokalnie |
|---|---|---|---|---|---|---|
| Co to jest | mapa aktualnych **ofert** | aplikacja mobilna + dostawa | katalog gospodarstw (fundacja) | mapa gospodarstw i ogłoszenia (Wix) | ogłoszenia samozbiorów (od 2017) | ogłoszenia ogólne |
| Skala (deklarowana) | pilot: 4 oferty | 10 tys.+ sprzedawców, 180 tys.+ aktywnych, 1 mln+ pobrań | 241 gospodarstw (25 w Wlkp.), 1 samozbiór | **[brak danych]** | ~391 ogłoszeń (15 z Wlkp.) | ogromna, rozproszona |
| Koszt dla sprzedawcy | 0 zł, 0% | płatne funkcje dodatkowe | 0 zł (darowizny) | **[brak danych]** | 0 zł | 0 zł / opłaty OLX |
| Mapa i promień | ✅ | ? | ✅ 10–100 km | ✅ | ❌ | ❌ |
| Samozbiory | ✅ osobna cena | ❌ | ✅ | ? | ✅ (bez mapy) | ❌ |
| Rezerwacja | ✅ + QR | zamówienie w aplikacji | ❌ | ❌ | ❌ (telefon) | ❌ |
| Oceny | ✅ tylko po potwierdzonej rezerwacji | w sklepach z aplikacjami | ❌ | ? | ❌ | ❌ / OLX |
| Wydarzenia | ✅ zapis bez konta | ❌ | ❌ | ❌ | ❌ | wydarzenia FB |
| Bez aplikacji i bez konta do przeglądania | ✅ | ❌ trzeba pobrać | ✅ | ✅ | ✅ | ✅/❌ |

Źródła: strony konkurentów (FoodFarmer, RolnikHandluje.pl i prostozpola.net sprawdzone 18.10.2026),
[rp.pl o FoodFarmerze](https://cyfrowa.rp.pl/biznes-ludzie-startupy/art44055801-warzywa-z-automatu-polski-start-up-rzuca-wyzwanie-dyskontom),
[myzbieramy.pl](https://myzbieramy.pl/).

**Pozostałe alternatywy:**
- e-sklepy z paczkami: Lokalny Rolnik (od 2024 grupa mamyito.pl), Paczka od Rolnika;
- targi i bazarki: Targ Pietruszkowy, Poznański Zielony Targ (soboty);
- kooperatywy i RWS;
- „-maty”: jabłkomat w Łącku, ziemniakomat;
- dla nadwyżek: jadłodzielnie, Foodsi, Too Good To Go (to nadwyżki firm, nie osób prywatnych);
- kampania naszesamozbiory.pl, którą lepiej mieć za **partnera** niż za konkurenta.

**Wzorce zagraniczne:**
- Marktschwärmer (DE): 10% prowizji, ok. 3 100 producentów;
- La Ruche qui dit Oui (FR): obecnie zamyka punkty, co pokazuje, że model punktów odbioru jest kosztowny;
- LocalHarvest (USA): 30–40 tys. farm w samoobsługowym katalogu.

**Pozycjonowanie (propozycja):**
> Dla mieszkańców Wielkopolski, którzy chcą kupować jedzenie od ludzi, którzy je wyhodowali lub
> zrobili, **Prosto z Pola** to mapa tego, co *dziś* jest dostępne w okolicy, z rezerwacją
> i odbiorem na kod QR. Grupy na Facebooku i katalogi gospodarstw pokazują, *kto* sprzedaje. My
> pokazujemy, *co, za ile i jak odebrać*. Opinie wystawiają tylko ci, którym sprzedający potwierdził rezerwację.

---

## 3. Produkt: mocne i słabe strony (SWOT)

### Mocne strony (S)
| | Mocna strona | Waga |
|---|---|---|
| S1 | Jasna, emocjonalna obietnica „Kupuj prosto z pola. Sprzedawaj bez pośredników.” i wyrazisty brand editorial/organic | wysoka |
| S2 | Przeglądanie bez konta; filtry odległości i kategorii zapisane w URL, gotowe na linki kampanijne (`pages/Offers/catalogParams.ts`) | wysoka |
| S3 | **Samozbiór** jako osobny tryb z niższą ceną obok „gotowe do odbioru” | wysoka |
| S4 | **Wydarzenia** (dni otwarte, samozbiory) z zapisem bez konta, czyli silnik lokalnego contentu | wysoka |
| S5 | Rezerwacja i odbiór na kod QR: namacalny rytuał, łatwy do pokazania w wideo | średnia |
| S6 | Opinie tylko po potwierdzonej rezerwacji, zgłoszenia i pełna moderacja | średnia |
| S7 | RODO-first (bez telefonu, nazwisk, NIP) i 0% prowizji, czyli dobry materiał na PR | średnia |
| S8 | Profile gospodarstw ze slugiem i opiniami, czyli fundament lokalnego SEO | średnia |
| S9 | Brandowane maile z notą antyphishing; kompletny panel admina (broadcasty, audyt, statystyki) | niska |

### Słabe strony (W): blokery wzrostu
| | Słaba strona | Priorytet |
|---|---|---|
| W1 | **SPA bez prerenderu i bez meta/OG per strona** (`frontend/index.html:13`): udostępnienia bez zdjęcia i ceny, słabe SEO | **wysoki** |
| W2 | **Zero analityki** i lejka: kampanii nie da się zmierzyć | **wysoki** |
| W3 | **Zmyślone liczby** na ekranie logowania (`frontend/src/core/locale/locale.ts:37-38`): ryzyko UOKiK i wizerunkowe | **wysoki** |
| W4 | Martwe linki do Regulaminu i Polityki (`RegisterPage.tsx:117-118`), stopka bez kontaktu | **wysoki** |
| W5 | Kafelki OSM niedozwolone produkcyjnie (`docs/mapa-openstreetmap-ograniczenia.md`): mapa może zniknąć w trakcie kampanii | **wysoki** |
| W6 | Bramka konta przy rezerwacji gubi ofertę, domyślnie wybiera rolę „Rolnik” (`useRegisterForm.ts:50`) i wymaga weryfikacji maila przed logowaniem | **wysoki** |
| W7 | Brak landing page'a, sekcji „jak to działa” i CTA dla sprzedających | **wysoki** |
| W8 | Brak udostępniania, plakatu z kodem QR dla rolnika i programu poleceń | **wysoki** |
| W9 | Brak maili o czacie, wygasłej ofercie, odrzuceniu rezerwacji i prośbie o opinię; czat bez odświeżania na żywo | **wysoki** |
| W10 | Brak opcji „za darmo” (cena musi być > 0, `backend/src/config/schemas.ts:125,155`), brak litrów (`package_unit` tylko kg/szt.), brak kategorii sery, wina, soki, przetwory; nazwy ról „Rolnik/Klient” | średni |
| W11 | Brak onboardingu sprzedającego (checklisty „lokalizacja → pierwsza oferta”) | średni |
| W12 | Karta oferty w katalogu bez odległości, miejscowości i reputacji | średni |
| W13 | Bundle JS 2,1 MB bez code-splittingu; domyślny favicon Vite | średni |
| W14 | Brak robots.txt, sitemapy (dziś soft-404), schema.org, strony 404; puste `alt`; oferty bez sluga | średni |
| W15 | Na telefonie publiczna nawigacja ukrywa Wydarzenia i Ulubione (brak menu) | średni |
| W16 | Ulubione tylko w localStorage, brak alertów „nowe w okolicy” | średni |
| W17 | Mylący napis „Sprzedawca” (klucz `offer.seller.verified`) bez weryfikacji; nieużywane `verified`, `pesticide_free`, `memberSince` | niski |
| W18 | Brak PWA (manifest, ikona na ekranie) | niski |

### Szanse (O)
- **Samozbiory**: fraza w Google Trends rośnie z ~0–11 (2023–24) do 56 (V 2026); brak ogólnopolskiej mapy. Lider SEO (myzbieramy.pl) nie ma mapy ani rezerwacji, a kontakt jest tylko telefoniczny. Trudność SEO niska do średniej.
- **„Pole dyniowe”** jesienią przebija samozbiory (IX 2026: 62). „Pole dyniowe poznań” jest w Trends oznaczone jako przebicie. Szansa na sezon 2027.
- **Sery zagrodowe, miody i przetwory**: brak agregatorów i słaba konkurencja w wynikach wyszukiwania (popyt mały, ale intencja zakupowa mocna).
- **Kosz świąteczny od lokalnych wytwórców**: wyraźny szczyt XI–XII. Do tego Betlejem Poznańskie (14.11.2026–6.01.2027).
- **Instytucje i wydarzenia w samym pilocie**:
  - Wielkopolskie Targi Rolnicze w **Sielinku** (gm. Opalenica, powiat nowotomyski, czerwiec);
  - LGD KOLD;
  - WODR Poznań („Poradnik Gospodarski”);
  - Polagra Premiery w Poznaniu (I 2027);
  - Dzień Sprzedaży Bezpośredniej (17.10, co roku).
- **AI-search**: kalendarz samozbiorów i indeks „skup vs sklep vs od rolnika” jako dane do cytowania przez media i ChatGPT/Perplexity.
- **Partnerstwa**: naszesamozbiory.pl, KGW, Stowarzyszenie Serowarów Farmerskich i Zagrodowych, jadłodzielnie, twórcy rolniczego TikToka.

### Zagrożenia (T)
- **T1 · Nazwa marki**: prostozpola.net (ten sam koncept), olejeprostozpola.pl, IG @prosto.z.pola, „Prosto z Pola sp. z o.o.” (Cieszanów). Domena prostozpola.pl jest zarejestrowana od 2013 i nie działa. Status znaków towarowych **[brak danych]**, więc sprawdzenie UPRP/EUIPO jest obowiązkowe.
- **T2 · FoodFarmer**: skala i aplikacja; pojawiał się w topagrar i Radiu ZET. Nie ścigamy się z nim zasięgiem ogólnopolskim, tylko gęstością lokalną i samozbiorami.
- **T3 · Zimny start**: pusta mapa zniechęca kupujących, a brak kupujących zniechęca sprzedających. Odpowiedzią jest kolejność „podaż przed popytem”, hiperlokalność i ogródki.
- **T4 · Prawo alkoholowe**: możliwe zaostrzenie i całkowity zakaz reklamy (X 2026).
- **T5 · Konflikt rolnik–działkowiec**: darmowe nadwyżki obok płatnych ofert. Potrzebne rozróżnienie w UI („Gospodarstwo” i „Z ogródka”).
- **T6 · Brak rezerwacji z zaliczką**: ryzyko, że klient nie przyjedzie, i frustracja rolnika (warto wprowadzić reputację kupujących).
- **T7 · Niska cyfryzacja części rolników 55+**: wymóg maila, silne hasło, brak telefonu. Potrzebny onboarding z pomocą człowieka.

---

## 4. SEO i kanały: najważniejsze wnioski

- **Nazewnictwo podaży w SEO** (Google Trends): „z gospodarstwa” > „od rolnika” ≈ „od producenta” ≫ „od gospodarza” ≫ „lokalny producent” i „wytwórca” (≈0).
  - W tytułach i H1 używamy „od rolnika” i „z gospodarstwa” oraz nazw kategorii (ser zagrodowy, miód od pszczelarza, przetwory domowe).
  - W tekstach: „rolnicy, gospodarze i lokalni wytwórcy”.
- **Programmatic SEO tylko wąsko**, według wzorca *owoc × województwo* oraz *Poznań*:
  - przykłady: `/samozbiory/[owoc]`, `/samozbiory/wielkopolskie`, `/samozbiory/poznan`, sezonowo `/pole-dyniowe/wielkopolskie`;
  - próg indeksowania: co najmniej 3 aktywne oferty, poniżej `noindex`;
  - nie robić stron dla gmin, bo „samozbiory nowy tomyśl” nie ma żadnych podpowiedzi w Google.
  - Prawdziwy długi ogon to **profile gospodarstw i wydarzenia** (ludzie szukają nazw).
- **Warunek konieczny SEO:** prerender lub SSR stron publicznych, robots.txt (z dostępem dla botów AI), sitemapa, schema.org (LocalBusiness, Product/Offer, Event, FAQPage, BreadcrumbList), kody 410 lub przekierowania dla wygasłych ofert.
- **Media i PR:**
  - lokalne: pnt.info.pl, Nowotomyski Magazyn, Głos Wielkopolski (sezonowe zestawienia samozbiorów i farm dyniowych), Radio Poznań, epoznan, mamywpoznaniu.pl;
  - rolnicze: TPR i topagrar (AgroHorti Media, **Poznań**), farmer.pl, wiescirolnicze (dział KGW), agroprofil (Suchy Las);
  - ogrodnicze: miesięcznik „Działkowiec” i Okręg PZD Poznań.
  - Media nie mają działów prasowych, więc piszemy do redaktorów z historią opartą na danych.
- **Social:** Facebook to główny kanał handlu (grupy lokalne). Rolniczy TikTok rośnie (@rolnik.nieprofesjonalny ponad 230 tys., „Rolnik Na Każdą Okazję” ~125 tys.). Klikają się kontrast cen, tłumy na samozbiorach i samoobsługowe automaty sprzedażowe („-maty”).

Pełna lista mediów, instytucji i terminów trafi do planu działań (dokument 03).

---

## 5. Rekomendacje strategiczne

1. **Decyzja o nazwie przed promocją** (T1): sprawdzenie znaków w UPRP i EUIPO, potem albo wyróżnik w nazwie i domenie, albo zmiana nazwy. Landing page'e budujemy tak, żeby nazwa i logo były **w jednym miejscu** (i18n + komponent `Logo`), wtedy ewentualna zmiana kosztuje godzinę, a nie przebudowę.
2. **Najpierw „infrastruktura wzrostu”, potem kampanie.** Lista warunków startu jest w specyfikacji ([03](03-specyfikacja-landing-pages.md), sekcja 6).
3. **Klin wejścia:**
   - kolejność geograficzna: powiat nowotomyski → Poznań i okolice;
   - kolejność podaży: wytwórcy (XI–XII) → rolnicy i sadownicy (I–IV, przed sezonem) → kupujący (V–IX, samozbiory) → ogródki (VII–IX).
4. **Komunikacja:** „co dziś dojrzało”, „uczciwa cena”, „nic się nie zmarnuje”, „pewny odbiór”. Bez obietnicy „najtaniej” i bez zmyślonych liczb.
5. **Produkt pod nowy zakres podaży:**
   - opcja „za darmo / oddam”;
   - role „Sprzedaję lub oddaję” i „Kupuję”;
   - kategorie: sery, przetwory i słoiki, soki i napoje bezalkoholowe, z ogródka;
   - jednostki objętości (l, ml);
   - etykieta „Gospodarstwo” i „Z ogródka”.
6. **Wino:** do czasu opinii prawnej poza kategoriami i promocją.

## 6. Brakujące kompetencje i skille
- **Doinstalowane 18.10.2026:** cro, referrals, ads, pricing, competitor-profiling, competitors, copy-editing, sales-enablement, free-tools, lead-magnets, influencer-marketing, events.
- **Employer Branding:** brak sensownego skilla. Na tym etapie (bez rekrutacji) wątek EB ujmę w planie jako program ambasadorów i lokalnych „opiekunów regionu”.
- **Poza zasięgiem AI, potrzebny człowiek:**
  - **prawnik**: znak towarowy, alkohol, ROD, regulamin i polityka prywatności (RODO);
  - **rzecznik patentowy** (znak);
  - **fotograf w terenie** do zdjęć prawdziwych gospodarstw (zamiast stocków).
