# 05 · Narzędzia marketingowe w panelu admina

**Data:** 2026-10-18 · **Status:** etap 1 wdrożony (bez publikacji przez API platform)
Plan, któremu służą te narzędzia: [04 · Plan promocji](04-plan-promocji-10-miesiecy.md).

## Co jest w panelu

| Moduł | Adres | Do czego |
|---|---|---|
| Analityka | `/admin/analityka` | ruch z `track()`: odwiedziny, lejek landing → CTA → rejestracja, kampanie UTM, zdarzenia, źródła wejść, urządzenia |
| Studio treści | `/admin/studio` | posty: fakty → teksty pod kanały (AI albo ręcznie) → kontrola zgodności → akceptacja → publikacja |
| Asystent odpowiedzi | `/admin/asystent` | 3 propozycje komentarza do posta z grupy, lista grup, historia odpowiedzi |
| Radar wydarzeń | `/admin/radar` | wydarzenia w okolicy z kalendarzy imprez w sieci + nasze wydarzenia → pomysły na posty |
| Modele AI | `/admin/modele-ai` | dostawcy modeli, kolejność prób, test, dzisiejsze zużycie |

## Pierwsze uruchomienie

1. `backend/.env`: `SECRETS_KEY` (64 znaki hex). Klucz szyfruje klucze API w bazie.
   Bez niego panel nie zapisze klucza. `BRAND_NAME` to nazwa marki w tekstach AI (dziś „Prosto z Pola”).
   Klucz API jest **jawny w formularzu edycji modelu** (decyzja autora); lista pokazuje tylko końcówkę.
   Bezpiecznik: zmiana serwera (adresu lub dostawcy) bez nowego klucza usuwa stary klucz, żeby klucz
   jednego dostawcy nie poleciał do innego.
2. **Modele AI:** dodaj co najmniej jeden model, np.:
   - Groq: klucz z console.groq.com;
   - Cloudflare Workers AI: token + Account ID w adresie.

   Potem kliknij „Testuj”. Kolejność na liście to kolejność prób, a przy błędzie lub limicie system bierze następny model.
3. **Radar → Źródła:** dodaj kalendarze imprez (portale lokalne, strony gmin, WODR, LGD).
   Najlepiej kanały RSS. Radar pobiera je sam codziennie o 6:30 albo po kliknięciu „Pobierz teraz”.
4. **Asystent → Grupy:** wpisz grupy, w których działasz. Zaznacz zgodę administratora.
5. Przeciągnij zakładkę „Wyślij do asystenta” na pasek przeglądarki (instrukcja jest w panelu).

## Zasady wbudowane w narzędzia (z planu 04)

- **Kontrola zgodności** przy każdym tekście (`backend/src/lib/marketing/compliance.ts`):
  - **blokuje** akceptację przy:
    - „eko/bio/ekologiczny”;
    - alkoholu;
    - „najtaniej”;
    - pustym tekście;
    - przekroczeniu limitu znaków platformy;
  - **ostrzega** przy:
    - liczbach bez źródła;
    - wykrzyknikach;
    - korpomowie;
    - „zweryfikowany”;
    - słowie „sprzedam” w kontekście ROD;
    - poście w grupie bez ujawnienia, że to nasz projekt (zakaz kryptoreklamy).
- **Akceptacja dotyczy konkretnej treści.** Zmiana tekstu zaakceptowanego posta cofa go do szkicu.
- **Grupy:** najwyżej 1 nasz post na 30 dni w danej grupie (panel ostrzega).
- **Prywatność:**
  - do modeli idą tylko fakty z briefu i tekst, który wkleisz;
  - treści cudzych postów nie zapisujemy (w historii jest tylko link i nasza odpowiedź);
  - analityka działa bez ciasteczek i bez IP, a odwiedzający jest rozpoznawalny tylko w obrębie dnia;
  - klucz dnia (sól skrótu) istnieje tylko w pamięci backendu: nie trafia do bazy, binlogu ani kopii;
  - log dostępu serwera nie zapisuje IP ani przeglądarki dla `/api/analytics`.
- **Radar:**
  - tylko adresy publiczne (blokada SSRF, także zapisy IPv6 i podmiana DNS — adres sprawdzany w chwili łączenia);
  - respektuje robots.txt;
  - pobiera raz dziennie;
  - zapisuje tytuł, datę, miejsce i link.

## Czego się nie da (i dlaczego)

- **Grupy na Facebooku: publikacja, czytanie postów, auto-komentarze.**
  - Meta wyłączyła API grup w 2024 r.
  - Automatyczne czytanie i komentowanie łamie regulamin i grozi blokadą konta.
  - Dlatego działa tryb półręczny: zakładka lub wklejenie tekstu → propozycje → „Kopiuj i otwórz”.
- **Wydarzenia z Facebooka:** API nie udostępnia ich wyszukiwania (od 2018 r.). Radar korzysta ze stron WWW.
- **Darmowy Claude:** Anthropic nie ma darmowego API. Claude jest w panelu jako opcja płatna.

## Etap 2 (gdy będą domena, hosting HTTPS i profile marki)

- Publikacja jednym kliknięciem:
  - **strona FB** i **Instagram** przez Graph API (aplikacja Meta, strona marki, konto firmowe IG);
  - **LinkedIn** z profilu autora;
  - **X**: darmowy dostęp do API jest mocno ograniczony, więc limity trzeba sprawdzić przed wdrożeniem.
- Harmonogram publikacji (`node-cron`, tak jak auto-publikacja ofert).
- Skrzynka komentarzy pod **własnymi** postami (FB, IG) z odpowiedzią z panelu.
- Statystyki postów z platform w Analityce.

Do tego czasu przyciski „Otwórz z gotowym tekstem” (X, LinkedIn) i „Kopiuj i otwórz” (FB, IG, grupy) skracają publikację do jednego wklejenia.
