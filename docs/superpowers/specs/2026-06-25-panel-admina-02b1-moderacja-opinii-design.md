# Panel admina — Moduł 2B1: Moderacja opinii — spec

**Data:** 2026-06-25
**Plan ogólny:** `docs/superpowers/plans/2026-06-22-panel-admina-plan-ogolny.md`
**Spec parasolowy:** `docs/superpowers/specs/2026-06-22-panel-admina-design.md`
**Poprzednie moduły (zależności):**
- 2A — Rozmowy z administracją (kanał wiadomości admin↔użytkownik; B1 używa go do powiadomień).
- 2C — Moderacja ofert/wydarzeń (wzór: przeglądarka + półlock + powiadomienie; B1 jest jego kalką dla opinii).

**Status:** zaakceptowany w brainstormingu (2026-06-25), przed planem implementacji.

---

## Kontekst i geneza

Punkt 2 planu („Moderacja treści") zdekomponowano na A / C / B. Moduł **B** odłożony w specu C obejmował
dwie rzeczy: **moderację opinii** oraz **zgłoszenia treści przez użytkowników**. Decyzją autora
(2026-06-25) rozbijamy go dalej:

- **B1 — Moderacja opinii** (ten spec): admin reaguje na obraźliwe / spamowe opinie (kciuk + komentarz).
- **B2 — Zgłoszenia treści** (osobny, późniejszy cykl): użytkownik zgłasza treść, admin ma kolejkę.

Decyzje z brainstormingu (2026-06-25):
- Obiektem moderacji jest **cała opinia** (kciuk + komentarz), bo kciuk to dane reputacyjne idące w parze
  z komentarzem. Dwie akcje:
  - **Usuń** (twardo) — cała opinia znika (kciuk + komentarz). Dla spamu / czystej obrazy. **Cicho** (bez
    powiadomienia). Dostępne **masowo** (zaznacz N → usuń jednym klikiem).
  - **Ukryj** — cała opinia (kciuk **nie liczy się** do reputacji + komentarz niewidoczny), **odwracalne**.
    Autor **może poprawić** swój wpis (edycja opinii już istnieje), ale **nie odkryje go sam** — przywraca
    tylko admin (**półlock jak w C**). Ukrycie **automatycznie** powiadamia autora kanałem A.
- **Powiadomienie przy ukryciu** musi zawierać **nazwę rolnika**, którego dotyczy opinia (autor może mieć
  kilka opinii) + opcjonalny powód.
- Przeglądarka opinii to **trzecia zakładka** w `/admin/moderacja` (Oferty / Wydarzenia / **Opinie**):
  płaska lista wszystkich opinii, filtr widoczności, szukajka (autor / rolnik / treść), operacje masowe.
  Szukajka po nazwie rolnika daje de facto widok „per rolnik" (bez osobnego ekranu).

---

## 1. Zakres

### Wchodzi
- **Zakładka „Opinie"** w `/admin/moderacja` (trzecia obok Oferty/Wydarzenia, ikona spójna z resztą panelu):
  płaska lista wszystkich opinii, paginacja kursorowa (wzór `list_users` / C), filtr widoczności
  (Wszystkie / Widoczne / Ukryte), szukajka (nazwa autora · nazwa rolnika · treść komentarza).
- **Ukrycie** opinii (półlock) + **Przywrócenie** (odblokowanie) — pojedyncze, z opcjonalnym powodem.
- **Twarde usunięcie** opinii — pojedyncze **oraz masowe** (zaznaczanie wielu wierszy), bez powiadomienia.
- **Powiadomienie autora** przy ukryciu (kanał A, automat + opcjonalny powód, z nazwą rolnika).
- **Panel autora** (`Konto → Opinie → przeze mnie`): ukryta opinia pokazuje stan „Ukryta do poprawy";
  edycja dostępna, samodzielne przywrócenie zablokowane.
- **Liczniki reputacji i publiczny profil** wykluczają ukryte opinie.

### NIE wchodzi
- Zgłoszenia treści przez użytkowników → moduł **B2**.
- Moderacja samych „fałszywych" kciuków bez komentarza w sposób automatyczny / wykrywanie manipulacji
  reputacją — poza zakresem (admin może je usunąć ręcznie jak każdą inną opinię, ale nie ma detekcji).
- Masowe **ukrywanie** — ukrycie jest z natury pojedyncze i refleksyjne (wiąże się z powiadomieniem
  o poprawie). Masowo działa tylko **usuwanie**.
- Powiadamianie admina, że autor poprawił ukrytą opinię — świadomie odłożone (admin sprawdza sam
  przez filtr „Ukryte"), spójnie z analogiczną decyzją w C.
- Broadcast do grup → Punkt 3 planu.

---

## 2. Model danych

Dodajemy **dwie kolumny** do `reviews` (migracja dev przez autora) — rozdzielamy **stan ukrycia**
od **atrybucji**, dokładnie jak w ofertach/wydarzeniach (gdzie lock to `archived_at`/`hidden_at`,
a `moderated_by` to tylko „kto"):

```sql
ALTER TABLE reviews ADD COLUMN moderated_by BIGINT UNSIGNED NULL AFTER comment,
  ADD CONSTRAINT fk_reviews_moderated_by FOREIGN KEY (moderated_by)
    REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE reviews ADD COLUMN moderated_at TIMESTAMP NULL AFTER moderated_by;
```

- **`moderated_at IS NOT NULL` ⇒ opinia ukryta** — to jest predykat stanu ukrycia (nośnik locka).
  Używany wszędzie w czytaniach: liczniki reputacji, publiczna lista, lista admina, flaga `isModerated`.
- `moderated_by` ⇒ **tylko atrybucja** „który admin ukrył". NIE jest predykatem ukrycia.
- **Ukrycie:** `moderated_by = <admin>, moderated_at = NOW()`. **Przywrócenie:** czyści OBA (`NULL`).
- **Brak** odpowiednika `moderated_prev_status` z ofert — opinia nie ma statusu cyklu życia.
- `moderated_by ON DELETE SET NULL`: usunięcie konta admina gubi **tylko atrybucję** — `moderated_at`
  zostaje, więc opinia **pozostaje ukryta** (decyzja moderacyjna przeżywa usunięcie admina).
  > **Uwaga projektowa (final review 2026-06-25):** gdyby `moderated_by` był jednocześnie predykatem
  > ukrycia (`moderated_by IS NULL`), to `ON DELETE SET NULL` przy usunięciu admina odkrywałby jego
  > opinie. Dlatego ukrycie trzyma osobna kolumna `moderated_at`.

**Audit log — bez migracji.** Reużywamy istniejących wartości ENUM `audit_log.action`:
- `moderate_hide` — ukrycie opinii (`entity_type = 'review'`),
- `moderate_restore` — przywrócenie opinii (`entity_type = 'review'`),
- `hard_delete` — twarde usunięcie opinii (`entity_type = 'review'`; przy masowym usuwaniu jeden wpis
  audytu na usuniętą opinię).

`entity_type` jest stringiem (nie ENUM), więc `'review'` nie wymaga zmiany schematu.

---

## 3. Liczniki reputacji = tylko widoczne opinie

`users.thumbs_up` / `thumbs_down` to zdenormalizowane liczniki przeliczane z `reviews` przez
`COUNT(*) … WHERE farmer_id = ? AND rating = ?`. Reguła modułu:

> **Liczniki reputacji liczą wyłącznie widoczne opinie** (`moderated_at IS NULL`).

Konsekwencje:
- Istniejący recompute w `upsert_review` dostaje warunek `AND moderated_at IS NULL` (inaczej edycja autora
  ukrytej opinii „odzyskałaby" jej kciuk do licznika).
- Każda nowa akcja (ukryj / przywróć / usuń) przelicza `thumbs_*` dotkniętego rolnika z tym samym warunkiem,
  w tej samej transakcji co mutacja, z `SELECT … FOR UPDATE` na wierszu rolnika (wzór `upsert_review` —
  serializacja równoległych zmian liczników).
- **Edycja autora (`upsert_review`) NIE rusza `moderated_at`/`moderated_by`** — opinia zostaje ukryta dopóki
  admin nie przywróci. Półlock egzekwowany na poziomie zapytania.
- Masowe usunięcie obejmujące wielu rolników: recompute `thumbs_*` dla **każdego dotkniętego `farmer_id`**.

## 4. Publiczny profil rolnika

`list_reviews_about` (publiczna lista opinii o rolniku) dostaje warunek `AND rv.moderated_at IS NULL` —
ukryte opinie nie pojawiają się publicznie. (Liczniki kciuków na profilu już biorą się z `users.thumbs_*`,
które po pkt. 3 wykluczają ukryte.)

---

## 5. Akcje admina (szczegółowo)

| Akcja | Zakres | Mutacja | Liczniki | Audit | Powiadomienie (kanał A) |
|---|---|---|---|---|---|
| **Ukryj** | pojedyncza | `moderated_by = admin` | przeliczenie (wyklucza ukryte) | `moderate_hide` / `review` | **Automat** + opcjonalny powód; treść zawiera **nazwę rolnika** |
| **Przywróć** | pojedyncza | `moderated_by = NULL` | przeliczenie | `moderate_restore` / `review` | brak |
| **Usuń** | pojedyncza + **masowa** | `DELETE FROM reviews WHERE id IN (…)` | przeliczenie per dotknięty rolnik | `hard_delete` / `review` (1 wpis / opinię) | **brak** (ciche czyszczenie spamu) |

Powiadomienie ukrycia idzie przez istniejące `send_admin_message` (kanał A), wzorem `notifyOwner` z C.
Treść: nazwa rolnika, którego dotyczy opinia, informacja że opinię ukryto do poprawy + opcjonalny powód
wpisany przez admina. Odbiorcą jest **autor** opinii (`reviews.author_id`); jeśli `author_id IS NULL`
(autor usunął konto) — nie ma kogo powiadamiać (akcja przebiega bez powiadomienia, opinia i tak zwykle
zanonimizowana). Ukrycie opinii bez autora jest dopuszczalne (np. osierocony obraźliwy komentarz).

---

## 6. Powierzchnie UI

### 6.1 Admin — zakładka „Opinie" w `/admin/moderacja`
- Trzecia zakładka obok Oferty / Wydarzenia (wzór `AdminModerationPage`).
- Lista wszystkich opinii, paginacja kursorowa (sort: `updated_at DESC, id DESC`, wzór `review_select`).
- **Filtr widoczności:** Wszystkie / Widoczne (`moderated_at IS NULL`) / Ukryte (`moderated_at IS NOT NULL`).
- **Szukajka:** dopasowanie do nazwy autora (`display_name`), nazwy rolnika (`farm_name`/`display_name`)
  lub treści komentarza (`LIKE`, z escapowaniem wildcardów `%` `_` `\` jak w `buildUsersFilter`).
- **Wiersz opinii** pokazuje: werdykt (kciuk ↑/↓), komentarz (lub „— brak komentarza —"), autora, rolnika,
  datę, stan (widoczna / ukryta). Akcje: **Ukryj** (gdy widoczna) / **Przywróć** (gdy ukryta) + **Usuń**.
- **Operacje masowe:** checkbox przy każdym wierszu + nagłówkowy „zaznacz wszystkie na stronie";
  pasek akcji „Usuń zaznaczone (N)" → modal potwierdzenia → jedno wywołanie usuwa wszystkie zaznaczone.

### 6.2 Autor — `Konto → Opinie → przeze mnie`
- Ukryta opinia w `ReviewCard` dostaje baner **„Ukryta do poprawy"** (analogicznie do banera „do poprawy"
  z panelu rolnika w C).
- Edycja opinii dostępna (autor poprawia treść / werdykt przez istniejący `FarmerReviewModal`).
- Samodzielne przywrócenie **niemożliwe** (półlock; przywraca tylko admin). UI nie pokazuje żadnego
  przycisku „odkryj".
- `list_reviews_by` (opinie autora) musi zwracać flagę ukrycia (np. `isModerated`), żeby front pokazał baner.

### 6.3 Publiczny profil rolnika
- Ukryte opinie nie pojawiają się (pkt 4). Bez dodatkowego UI.

---

## 7. Backend (reużycie wzorca C)

Nowe query w `src/query/admin_moderation/`:
- `list_all_reviews.ts` — lista wszystkich opinii dla admina (filtr widoczności + szukajka + kursor).
- `moderate_review.ts` — `moderate_hide_review` / `moderate_restore_review` (mutacja + recompute + audit
  + powiadomienie przy hide).
- `admin_delete_reviews.ts` — twarde usunięcie pojedyncze i masowe (`id[]`), recompute per dotknięty rolnik,
  audit per opinię.

Trasy w `admin_api.ts` (wszystkie `...adminOnly`):
- `GET /api/admin/reviews` — lista (query: `visibility`, `q`, `cursor`, `limit`).
- `POST /api/admin/reviews/:id/hide` — ukryj (body: opcjonalny `reason`).
- `POST /api/admin/reviews/:id/restore` — przywróć.
- `POST /api/admin/reviews/delete` — usuń (body: `ids: number[]`, 1..N).

Modyfikacje istniejących query:
- `upsert_review.ts` — recompute liczników z `AND moderated_at IS NULL`.
- `list_reviews_about.ts` — `AND rv.moderated_at IS NULL` (publiczna lista).
- `list_reviews_by.ts` — dorzucić `isModerated` (flaga dla banera autora).
- `review_select.ts` — w razie potrzeby wspólny `moderated_by` w SELECT (dla admina i flagi autora).

## 8. Frontend (reużycie wzorca C)

- `pages/Admin/moderation/useModerationReviews.ts` — logika listy (filtr, szukajka z debounce 300ms
  jak w `useAdminUsers`, paginacja, zaznaczanie masowe).
- `pages/Admin/moderation/useModerationReviewActions.ts` — akcje (hide/restore/delete + bulk delete),
  obsługa błędów i odświeżenie listy (wzór `useModerationActions`).
- `pages/Admin/moderation/ModerationReviewRow.tsx` — wiersz opinii + checkbox + akcje.
- Zakładka „Opinie" w `AdminModerationPage.tsx`; reużycie generycznego `ModerationActionModal`
  (powód ukrycia) + nowy modal potwierdzenia masowego usunięcia.
- `api/moderation.ts` — funkcje na nowe trasy.
- `pages/Account/reviews/ReviewCard.tsx` — baner „Ukryta do poprawy" gdy `isModerated`.
- i18n pod `admin.moderation.reviews.*` (i ewentualnie `account.reviews.*` dla banera autora).

---

## 9. Zasady globalne panelu (z planu ogólnego)

- Admin = konto systemowe; akcje przez `...adminOnly`.
- Każda akcja admina → `audit_log` przez `writeAudit`; błąd audytu logujemy, ale nie wywracamy mutacji
  (wzór z C — `try/catch` wokół `writeAudit`).
- Konwencje CLAUDE.md: arrow functions; testy w `__test/`; i18n `admin.*`; modale w `forestModalHeaderStyles`;
  logika w hookach, widok w komponentach; surowy SQL przez pulę mysql2; commity robi autor ręcznie.

## 10. Migracja dev (do wykonania przez autora)

```sql
ALTER TABLE reviews ADD COLUMN moderated_by BIGINT UNSIGNED NULL AFTER comment,
  ADD CONSTRAINT fk_reviews_moderated_by FOREIGN KEY (moderated_by)
    REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE reviews ADD COLUMN moderated_at TIMESTAMP NULL AFTER moderated_by;
```

Bez zmian w `audit_log` (reużycie istniejących `moderate_hide` / `moderate_restore` / `hard_delete`).

## 11. Testy (zakres do pokrycia w planie)

- `upsert_review`: recompute pomija ukryte; edycja autora nie zdejmuje `moderated_by`.
- `moderate_hide_review` / `moderate_restore_review`: mutacja `moderated_by`, recompute liczników,
  audit, powiadomienie z nazwą rolnika (hide), brak powiadomienia (restore).
- `admin_delete_reviews`: usunięcie pojedyncze i masowe, recompute per rolnik, audit per opinię,
  brak powiadomienia.
- `list_all_reviews`: filtr widoczności, szukajka (autor/rolnik/komentarz), escapowanie wildcardów, kursor.
- `list_reviews_about`: ukryte nie wychodzą publicznie.
- Guardy: trasy `/api/admin/reviews/*` odrzucają nie-admina (403).
- Front: baner „do poprawy" w `ReviewCard`; zaznaczanie masowe + „Usuń zaznaczone".

---

Zob. spec C (`2026-06-23-panel-admina-02c-moderacja-tresci-design.md`) — wzór półlocka i powiadomień,
oraz spec A (`2026-06-23-panel-admina-02a-rozmowy-z-administracja-design.md`) — kanał powiadomień.
