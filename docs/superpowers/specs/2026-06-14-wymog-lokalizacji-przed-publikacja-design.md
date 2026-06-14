# Wymóg lokalizacji przed publikacją oferty — Design

> Data: 2026-06-14. Decyzja biznesowa do modułu Lokalizacja (`/konto/lokalizacja`) i ofert.
> **Reguła repo: Claude NIE commituje.** Autor commituje ręcznie po review.

## Decyzja biznesowa (zatwierdzona)

**Wariant: wymóg przy publikacji.** Rolnik może tworzyć i zapisywać oferty jako **szkice bez
lokalizacji**, ale **upublicznienie oferty wymaga ustawionej lokalizacji gospodarstwa**.

Uzasadnienie: lokalizacja jest sednem produktu (klient znajduje rolnika „w okolicy"); jest
**per-rolnik** (kolumny `loc_*` na `users`, oferty dziedziczą przez JOIN), więc ustawiana **raz** —
koszt dla rolnika jednorazowy. Bramka przy publikacji daje brak friction na starcie (szkice)
i gwarancję, że każda publiczna oferta jest znajdowalna. Odrzucono: „bez wymuszania" (ryzyko
ofert-widm bez mapy) i „twardy wymóg na każdą ofertę" (frustruje przy pierwszym kontakcie).

**Odłożone (NIE w tym zakresie):** wiele lokalizacji per rolnik / wybór lokalizacji per oferta.
Spekulacyjne (YAGNI). Kolumny `offers.address/lat/lng/directions` (nieużywane) zostają jako
„polisa" — gdyby kiedyś pojawiła się realna potrzeba per-oferta, da się to dołożyć bez bólu.

## Stan obecny (z kodu)

Ofertę czyni **publiczną** (`status = 'active'`) tylko:
- `create_offer` z `publish = true` (nowa oferta publikowana od razu),
- `restore_offer` (archiwum → aktywna, ponowne upublicznienie).

Edycja (`update_offer`) **nie zmienia statusu**. Brak osobnej trasy „publikuj szkic" oraz
auto-publikacji przez cron (scheduler tylko domyka wygasłe). Czyli bramki potrzebne w **dwóch**
miejscach: `create_offer` (gdy publish) i `restore_offer`.

## Backend — egzekwowanie

Egzekwujemy w **warstwie zapytań** (jedno źródło prawdy, nie do obejścia przez żadną trasę;
spójne z tym, że `create_offer` już robi walidację zależną od bazy — `resolvePackage`).

1. **Nowe zapytanie** `backend/src/query/users/has_location.ts`:
   `has_location(userId: number): Promise<boolean>` — `true`, gdy `loc_lat` **oraz** `loc_lng`
   są niepuste (`IS NOT NULL`). Lekki `SELECT` z `LIMIT 1`.
2. **`create_offer`** — gdy `input.publish === true`: jeśli `!(await has_location(ctx.sellerId))`
   → `return fail('api.offers.locationRequired')` przed INSERT. Ścieżka szkicu (`publish=false`)
   bez zmian.
3. **`restore_offer`** — przed UPDATE: jeśli `!(await has_location(ctx.sellerId))`
   → `return fail('api.offers.locationRequired')`.
4. **i18n backendu** (klucz zwracany jako `message`): `api.offers.locationRequired`.

Kod błędu HTTP: trasy mapują `fail()` na 400 (jak pozostała walidacja oferty) — bez zmian w trasach.

## Frontend — UX

Proaktywnie (prowadzimy rolnika) + odpornie (fallback na błąd backendu).

5. **`useOfferForm`** — przy montażu dociąga status lokalizacji (`getLocation` z `api/location`)
   i wystawia `hasLocation: boolean` (true, gdy `lat !== null && lng !== null`).
6. **`OfferForm`** — gdy `!hasLocation`:
   - przycisk **„Publikuj" zablokowany** (`disabled`) z tooltipem,
   - **Alert** nad przyciskami z linkiem do `/konto/lokalizacja`
     („Aby opublikować ofertę, najpierw ustaw lokalizację gospodarstwa."),
   - **„Zapisz szkic" działa normalnie.**
7. **Fallback** — jeśli publikacja zwróci `api.offers.locationRequired` (wyścig: lokalizacja
   usunięta między wczytaniem a wysłaniem), `useOfferForm` pokazuje `notifications` z tłumaczeniem
   tego klucza. Klucz i18n frontu: `api.offers.locationRequired` (ten sam string co backend zwraca).

## Komunikaty (i18n)

- Backend zwraca **klucz** `api.offers.locationRequired`; front go tłumaczy.
- Front dodaje do słownika: `api.offers.locationRequired` (treść komunikatu/notyfikacji) oraz
  teksty UI Alertu i tooltipa (np. `offers.form.locationRequiredTitle`,
  `offers.form.locationRequiredLink`) — pod istniejącym kluczem głównym `offers.*`.

## Testy

- **Backend (Vitest):** `create_offer` z `publish=true` bez lokalizacji → `fail('api.offers.locationRequired')`,
  z lokalizacją → sukces; `publish=false` bez lokalizacji → sukces (szkic). `restore_offer` bez
  lokalizacji → fail; z lokalizacją → sukces. (Mock/seed `users.loc_*` w dev DB lub mock `has_location`.)
- **Front:** `tsc`/`eslint`/`vite build`; weryfikacja w przeglądarce (autor): bez lokalizacji
  „Publikuj" zablokowany + Alert z linkiem, „Zapisz szkic" działa; po ustawieniu lokalizacji
  „Publikuj" odblokowany i publikuje.

## Poza zakresem

- Trasa „publikuj istniejący szkic" (nie istnieje dziś) — gdy powstanie, MUSI użyć `has_location`.
- Auto-publikacja przez cron — nie istnieje; gdy powstanie, ten sam check.
- Wiele lokalizacji / lokalizacja per oferta — odłożone (YAGNI).
- Migracja istniejących ofert — brak; istniejące szkice zostają szkicami.
