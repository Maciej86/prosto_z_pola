# Edycja opinii z listy autora — spec

**Data:** 2026-06-25
**Kontekst:** domknięcie półlocka z modułu B1 (moderacja opinii) od strony klienta.
**Status:** zaakceptowany w brainstormingu (2026-06-25).

---

## Geneza

Po B1 ukryta opinia autora pokazuje na liście „Opinie → przeze mnie" baner **„Ukryta do poprawy"**,
ale lista (`ReviewsPage`/`ReviewCard`) nie ma żadnego przycisku edycji — autor nie ma jak realnie
poprawić treści z tego miejsca. Modal edycji opinii (`FarmerReviewModal` + hook `useFarmerReview`)
już istnieje i jest **wspólnym komponentem** (używany w `ReservationsPage` i `OverviewPage`),
tylko `ReviewsPage` nigdy nie został do niego podpięty.

## Zakres

### Wchodzi
- Przycisk **„Edytuj opinię"** na **każdej** karcie opinii autora (perspektywa `byMe`) w `ReviewsPage`.
- Klik otwiera **istniejący** współdzielony `FarmerReviewModal` (prefill łapki + komentarza),
  zapis przez `upsertReview`, po zapisie odświeżenie listy.

### NIE wchodzi
- Żadnych zmian w backendzie (edycja opinii działa przez istniejący `upsert_review`).
- Zmiana stanu ukrycia: edycja ukrytej opinii **nie** zdejmuje `moderated_at` (półlock — autor
  edytuje, ale nie odkrywa; o przywróceniu decyduje admin). Backend już to gwarantuje.
- Nowy komponent / ekstrakcja — modal jest już wspólny, nic nie tworzymy ani nie przenosimy.

## Zmiany (front-only)

1. **`frontend/src/pages/Account/reviews/ReviewsPage.tsx`**
   - `const review = useFarmerReview(byMe.reload)` (odświeżenie listy „przeze mnie" po zapisie).
   - Karta `byMe` dostaje `onEdit={(t) => review.open(t)}`.
   - Na dole strony: `<FarmerReviewModal {...review} onClose={review.close} onSubmit={review.submit} />`
     (wzorzec 1:1 z `ReservationsPage`).

2. **`frontend/src/pages/Account/reviews/ReviewCard.tsx`**
   - Nowy opcjonalny prop `onEdit?: (target: { farmerId: number; farmName: string }) => void`.
   - Gdy `perspective === 'byMe'` i `onEdit` podane → przycisk „Edytuj opinię" wołający
     `onEdit({ farmerId: review.farmerId, farmName: review.farmName ?? '' })`.
   - Przy ukrytej opinii przycisk renderuje się obok istniejącego banera „Ukryta do poprawy".

3. **i18n** (`frontend/src/core/locale/locale.ts`)
   - `account.reviews.editButton: 'Edytuj opinię'`. Bez tekstu na sztywno (konwencja CLAUDE.md).

## Przepływ

```
klik „Edytuj opinię"
  → useFarmerReview.open({ farmerId, farmName })   // dociąga istniejącą opinię (prefill)
    → FarmerReviewModal (łapka + komentarz)
      → submit → upsertReview → toast sukcesu → review.close → byMe.reload
```

Edycja ukrytej opinii: po `reload` karta dalej ma `isModerated === true` → baner „Ukryta do poprawy"
zostaje, zmienia się tylko treść komentarza/werdykt.

## Konwencje
Arrow functions; logika w hooku (`useFarmerReview`), widok w komponentach; modal w `forestModalHeaderStyles`
(FarmerReviewModal już to ma); i18n pod `account.reviews.*`; testy w `__test/`.

## Testy
- `ReviewCard`: karta `byMe` z `onEdit` renderuje przycisk „Edytuj opinię"; klik woła `onEdit`
  z `{ farmerId, farmName }` z opinii. Karta `aboutMe` (lub bez `onEdit`) przycisku nie pokazuje.
