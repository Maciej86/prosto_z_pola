# Panel admina — Moduł 2C: Moderacja treści (oferty i wydarzenia) — spec

**Data:** 2026-06-23
**Plan ogólny:** `docs/superpowers/plans/2026-06-22-panel-admina-plan-ogolny.md`
**Spec parasolowy:** `docs/superpowers/specs/2026-06-22-panel-admina-design.md`
**Poprzedni moduł (zależność):** 2A — Rozmowy z administracją (kanał wiadomości admin↔użytkownik;
moduł C używa go do powiadomień).
**Status:** zaakceptowany w brainstormingu (2026-06-23), przed planem implementacji.

---

## Kontekst i geneza

Punkt 2 planu („Moderacja treści") zdekomponowano na A/C/B. To moduł **C**: przeglądarka i moderacja
**ofert oraz wydarzeń** w panelu admina, z workflow „zablokuj → popraw → przywróć". Opinie (komentarze)
są poza zakresem (moduł B). Powiadomienia właściciela idą przez kanał rozmów z administracją (moduł A).

Decyzje z brainstormingu (2026-06-23):
- **Pełna edycja** treści przez admina (wszystkie pola), reużywając formularzy rolnika wyniesionych
  jako **wspólne komponenty**.
- Zakres: **oferty i wydarzenia** (opinie → B).
- **Ukrycie moderacyjne = workflow z półlockiem**: admin blokuje (treść znika z katalogu), rolnik
  **może edytować** (poprawić), ale **nie może sam przywrócić**; o przywróceniu / dalszej poprawie /
  usunięciu decyduje admin.
- **Powiadomienie automatyczne + opcjonalny powód** po każdej akcji, przez kanał A.
- Edycja adminowa: **osobne funkcje `admin_update_*`** (bez guardu właściciela), współdzielące
  walidację z wersją rolnika.

---

## 1. Zakres

### Wchodzi
- Zakładka **`/admin/moderacja`** (aktywacja istniejącego placeholdera `soon` w `nav.ts`, ikona `ShieldAlert`):
  dwie przeglądarki — **wszystkie oferty** i **wszystkie wydarzenia** (filtr statusu + szukajka, paginacja
  kursorowa wg wzoru `list_users`).
- **Pełna edycja** oferty/wydarzenia przez admina (wszystkie pola; wspólny formularz).
- **Ukrycie moderacyjne** (lock), **przywrócenie** (odblokowanie), **twarde usunięcie** — wszystkie
  z opcjonalnym powodem.
- **Powiadomienie** właściciela po każdej akcji (kanał A, automat + opcjonalny powód).
- **Panel rolnika**: oferta/wydarzenie zablokowane przez admina pokazuje stan „do poprawy"; edycja
  dostępna, przywrócenie zablokowane.

### NIE wchodzi
- Moderacja opinii / komentarzy → moduł B.
- Zgłoszenia treści przez użytkowników → moduł B.
- Broadcast do grup → Punkt 3 planu.
- Powiadamianie admina o tym, że rolnik poprawił zablokowaną treść (rolnik widnieje na liście
  „zamoderowane"; admin sprawdza sam) — świadomie odłożone (można dołożyć później).

---

## 2. Model danych

Dodajemy **jedną kolumnę** do `offers` i do `events` (migracja dev przez autora):

```sql
ALTER TABLE offers ADD COLUMN moderated_by BIGINT UNSIGNED NULL AFTER archived_reason,
  ADD CONSTRAINT fk_offers_moderated_by FOREIGN KEY (moderated_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE events ADD COLUMN moderated_by BIGINT UNSIGNED NULL AFTER hidden_at,
  ADD CONSTRAINT fk_events_moderated_by FOREIGN KEY (moderated_by) REFERENCES users (id) ON DELETE SET NULL;
```

- `moderated_by IS NOT NULL` ⇒ treść **zablokowana przez admina** (id admina, który zablokował).
- Ukrycie moderacyjne reużywa istniejącego mechanizmu znikania z katalogu:
  - oferta: `archived_at = NOW()`, `archived_reason = 'manual'`, `moderated_by = <admin>`,
  - wydarzenie: `hidden_at = NOW()`, `moderated_by = <admin>`.
- Dzięki temu **publiczny katalog nie wymaga zmian** (już pomija `archived`/`hidden`).
- `ON DELETE SET NULL`: usunięcie konta admina nie kasuje treści ani locka (lock zostaje, atrybucja znika).

**Półlock — egzekwowany po stronie rolnika (zapytania z guardem właściciela):**
- `restore_offer` (rolnik) i odkrycie wydarzenia (`set_event_hidden(false)`) dostają warunek
  `AND moderated_by IS NULL` → rolnik **nie przywróci** zamoderowanej treści.
- `update_offer` / `update_event` (rolnik) **bez** tego warunku → rolnik **może edytować** (poprawić).
  Edycja **nie** zdejmuje `moderated_by`.
- Tylko admin czyści `moderated_by` (przywrócenie/odblokowanie).

---

## 3. Backend

Query-per-file w `backend/src/query/admin_moderation/`, arrow functions, surowy SQL, testy w `__test/`.
Trasy w `admin_api.ts` pod `...adminOnly`. Każda akcja → `writeAudit` + powiadomienie (kanał A).

### 3.1 Przeglądarki
- `list_all_offers(filter, q, cursor, limit)` / `list_all_events(filter, q, cursor, limit)` — bez guardu
  właściciela; zwracają tytuł, status, właściciela (`display_name`), znacznik `moderatedBy`/`isModerated`,
  daty. Paginacja kursorowa (wzór `list_users.ts`). Filtr statusu (ENUM oferty/wydarzenia) + szukajka po tytule.

### 3.2 Edycja adminowa
- `admin_update_offer(offerId, input, ctx)` / `admin_update_event(eventId, input, ctx)` — **bez** `WHERE seller_id`/
  `organizer_id`. Współdzielą walidację (zod) i budowanie SQL z wersją rolnika (wyniesiony wspólny fragment,
  jeśli się opłaca; inaczej duplikacja minimalna). Po sukcesie → audyt + powiadomienie właściciela.

### 3.3 Akcje moderacyjne
- `moderate_hide_offer` / `moderate_hide_event` — ustawia ukrycie + `moderated_by = adminId`.
- `moderate_restore_offer` / `moderate_restore_event` — czyści `moderated_by` + odkrywa (archived_at/hidden_at = NULL).
- `admin_delete_offer` / `admin_delete_event` — wariant adminowy istniejącego twardego usunięcia (bez guardu właściciela).
- Każda akcja przyjmuje **opcjonalny `reason`** (string) doklejany do powiadomienia.

### 3.4 Powiadomienia (kanał A)
- Po każdej akcji wołamy `send_admin_message(ownerId, body, ctx)` (z modułu A): find-or-create wątku
  administracji właściciela, `from_admin = 1`. Treść generowana automatycznie wg akcji i tytułu treści
  (np. „Twoja oferta »{tytuł}« została ukryta przez administrację."), z opcjonalnym powodem w nowej linii.
- Usunięcie: treść powiadomienia wysłana **przed** twardym usunięciem (tytuł musi być znany).
- Audyt: nowe akcje (np. `moderate_hide` / `moderate_restore` / `admin_edit` / `admin_delete`) dodane do
  ENUM `audit_log.action` i typu `AuditAction` (migracja dev).

### 3.5 Lock w zapytaniach rolnika
- `restore_offer`, `set_event_hidden(false)`: dodać `AND moderated_by IS NULL` (rolnik nie przywróci).
- `get_my_offer`/`get_my_event` (lub odpowiednik): zwracać `moderatedBy`/`isModerated`, by panel rolnika
  pokazał stan „do poprawy".

---

## 4. Frontend — panel admina

- `/admin/moderacja` (zakładka): segment **Oferty** / **Wydarzenia** (np. `SegmentedControl` lub zakładki),
  każdy z filtrem statusu + szukajką + listą (paginacja „Pokaż więcej", wzór `useAdminUsers`/`usePaginatedList`).
- Wiersz: tytuł, właściciel, status, badge „zamoderowane" (gdy `isModerated`). Akcje: **Edytuj**, **Ukryj
  (moderuj)** / **Przywróć** (zależnie od stanu), **Usuń**.
- Akcje moderacyjne: modal potwierdzenia w `forestModalHeaderStyles` z polem **opcjonalnego powodu**
  (textarea), przycisk z animacją ładowania, modal otwarty do odpowiedzi API (wzór z modułu Użytkownicy).
- **Edycja**: wspólny formularz oferty/wydarzenia (Sekcja 5) — podstrona `/admin/moderacja/oferty/:id/edycja`
  (lub modal) zapisuje przez `admin_update_*`; po zapisie powrót do listy + powiadomienie z backendu.
- Logika w hookach (`useModerationOffers`, `useModerationEvents`, `useModerationActions`), widok w komponentach.
  i18n pod `admin.moderation.*`.

## 4b. Frontend — panel rolnika

- Oferta/wydarzenie z `isModerated` pokazuje **baner** „Zablokowane przez administrację — popraw treść;
  o przywróceniu decyduje administracja" (+ odsyłacz do wątku „Administracja", gdzie jest powód).
- Przycisk „przywróć/odkryj" **wyłączony** dla zamoderowanej treści; **edycja dostępna**.
- i18n pod istniejącym kluczem ofert/wydarzeń.

## 5. Wspólne formularze (DRY)

- `OfferForm`/`useOfferForm` i `EventForm`/`useEventForm` (dziś w `pages/Account/offer` i `pages/Account/events`,
  z rozdzielonym widokiem/logiką) wyniesione tak, by działały w obu kontekstach:
  - formularz dostaje **dane początkowe** + **funkcję zapisu** (rolnik → `update_offer`; admin → `admin_update_*`)
    + **akcję po zapisie / ścieżkę powrotu** przez propsy,
  - zero duplikacji formularza między panelem rolnika a admina.
- Lokalizacja wspólna do ustalenia w planie (np. `components/forms/` lub pozostawienie w obecnym miejscu
  z parametryzacją). Nie zmieniamy zachowania panelu rolnika.

## 6. Testy

### Backend (Vitest, `__test/`, integracyjne na bazie dev)
- `list_all_offers`/`list_all_events`: paginacja, filtr statusu, szukajka, brak guardu właściciela.
- `admin_update_*`: edycja cudzej treści (bez guardu), walidacja.
- moderacja: ukrycie ustawia `archived_at/hidden_at` + `moderated_by`; przywrócenie czyści oba.
- **półlock**: rolnik `restore_offer`/odkrycie odmawia gdy `moderated_by` ustawione; rolnik `update_offer`
  **działa** na zamoderowanej (poprawa), nie zdejmuje locka.
- powiadomienie: po akcji w wątku administracji właściciela pojawia się wiadomość `from_admin=1` (+ powód).
- audyt nowych akcji; usunięcie adminowe.

### Frontend (Vitest, `__test/`)
- hooki list moderacji (filtr/paginacja), hook akcji (ukryj/przywróć/usuń z powodem).
- panel rolnika: baner stanu + wyłączony przycisk przywrócenia dla `isModerated`.
- wspólny formularz w obu trybach (zapis rolnika vs admina).

## 7. Zgodność z konwencjami (CLAUDE.md)
- Arrow functions; query-per-file; testy w `__test/`; logika w hookach, widok w komponentach.
- Modale w `forestModalHeaderStyles`; i18n (`admin.moderation.*` + istniejące klucze ofert/wydarzeń).
- Surowy SQL przez pulę `mysql2`. Commity robi autor ręcznie.

## 8. Migracje dev (autor / implementer)
- `ALTER TABLE offers ADD moderated_by …`, `ALTER TABLE events ADD moderated_by …` (Sekcja 2).
- `ALTER TABLE audit_log MODIFY action ENUM(… + nowe akcje moderacji …)`.

## 9. Otwarte do rozstrzygnięcia w planie
- Edycja admina jako podstrona vs modal (wspólny formularz może preferować podstronę).
- Czy `admin_update_*` współdzieli budowanie SQL z `update_offer` przez wspólny helper, czy minimalna
  duplikacja (decyzja przy implementacji, zależnie od kształtu `update_offer`).
- Dokładny zestaw nowych akcji `audit_log.action`.
