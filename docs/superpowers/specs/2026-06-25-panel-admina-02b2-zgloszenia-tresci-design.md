# Panel admina — Moduł 2B2: Zgłoszenia treści — spec

**Data:** 2026-06-25
**Plan ogólny:** `docs/superpowers/plans/2026-06-22-panel-admina-plan-ogolny.md`
**Spec parasolowy:** `docs/superpowers/specs/2026-06-22-panel-admina-design.md`
**Poprzednie moduły (zależności / reużycie):**
- 2A — Rozmowy z administracją (kanał powiadomień — używany pośrednio przez akcje moderacyjne).
- 2C (C1/C2) — Moderacja ofert/wydarzeń; 2B1 — Moderacja opinii. B2 **reużywa** ich akcje (ukryj/przywróć/usuń/edytuj) jako reakcję na zgłoszenie.

**Status:** zaakceptowany w brainstormingu (2026-06-25), przed planem implementacji.

---

## Kontekst i geneza

Domknięcie Punktu 2 (Moderacja treści). C/B1 dały adminowi narzędzia do moderacji **ofert, wydarzeń
i opinii**. B2 dokłada warstwę **zgłoszeń od użytkowników**: zalogowany użytkownik zgłasza nieodpowiednią
treść → admin widzi **grupowaną kolejkę** → reaguje istniejącymi narzędziami i ręcznie domyka zgłoszenia.

Decyzje z brainstormingu (2026-06-25):
- **Zgłaszalne typy treści:** oferta, wydarzenie, opinia (dokładnie te, które admin umie zmoderować).
  Profil rolnika poza zakresem (jest blokada konta z Punktu 1).
- **Kto zgłasza:** tylko zalogowani (atrybucja + anty-spam, spójnie z opiniami/rezerwacjami).
- **Formularz:** kategoria powodu (ENUM) + opcjonalny komentarz.
- **Cykl życia + reakcja (wariant C):** akcje moderacyjne dostępne wprost z wiersza kolejki (reużycie
  B1/C), ale **domknięcie zgłoszenia zawsze ręczne** (admin klika „Rozpatrzone"/„Odrzucone").
- **Dedup (A1):** jeden **otwarty** zgłoszenie na parę (zgłaszający, treść). Drugi raz → komunikat.
- **Kolejka (B2):** **grupowana per treść** (jeden wiersz na treść + licznik zgłoszeń + rozkład powodów).
- **Umiejscowienie:** **osobna pozycja nawigacji „Zgłoszenia"** (`/admin/zgloszenia`) z plakietką
  liczby otwartych.

---

## 1. Zakres

### Wchodzi
- Tabela `reports` (polimorficzna: offer/event/review).
- **Zgłaszanie** (zalogowany): przycisk „Zgłoś" na stronie oferty, wydarzenia i karcie opinii (publicznie)
  → modal (kategoria + opcjonalny komentarz) → `POST /api/reports`. Dedup + blok zgłoszenia własnej treści.
- **Kolejka admina** `/admin/zgloszenia`: grupowana per treść, filtr statusu, paginacja kursorowa,
  rozwijanie do pojedynczych zgłoszeń.
- **Reakcja z kolejki:** akcje moderacyjne (reużycie B1/C) + ręczne „Rozpatrzone"/„Odrzucone" (domyka
  WSZYSTKIE otwarte zgłoszenia danej treści).
- **Auto-rozpatrzenie** otwartych zgłoszeń treści przy jej **twardym usunięciu** (rozszerzenie istniejących
  `admin_delete_offer/event` + `admin_delete_reviews`).
- **Plakietka** liczby otwartych zgłoszeń przy pozycji nawigacji.
- i18n: `reports.*` (front klient), `admin.reports.*` (panel), `api.reports.*` (komunikaty).

### NIE wchodzi
- Zgłaszanie profili rolników (→ blokada konta z Punktu 1).
- Powiadamianie zgłaszającego o wyniku (YAGNI). Właściciel treści dostaje powiadomienie z akcji
  moderacyjnej (kanał A — już istnieje).
- Audyt samego domknięcia zgłoszenia (zarządzanie kolejką; akcje moderacyjne i tak są audytowane) →
  **bez migracji `audit_log`**.
- Zgłaszanie przez niezalogowanych.

---

## 2. Model danych — tabela `reports`

```sql
CREATE TABLE reports (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reporter_id   BIGINT UNSIGNED NULL,                            -- NULL = zgłaszający usunął konto (zgłoszenie zostaje, atrybucja znika)
  content_type  ENUM('offer','event','review') NOT NULL,
  content_id    BIGINT UNSIGNED NOT NULL,                        -- polimorficzne, BEZ FK (różne tabele)
  reason        ENUM('spam','fraud','offensive','misleading','other') NOT NULL,
  comment       VARCHAR(500)    NULL,
  status        ENUM('open','resolved','dismissed') NOT NULL DEFAULT 'open',
  resolved_by   BIGINT UNSIGNED NULL,                            -- admin, który domknął
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at   TIMESTAMP       NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_reports_reporter FOREIGN KEY (reporter_id)
      REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_reports_resolver FOREIGN KEY (resolved_by)
      REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_reports_content (content_type, content_id, status),    -- grupowanie + lookup per treść
  KEY idx_reports_status_created (status, created_at)            -- kolejka wg statusu, najnowsze
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

- **Polimorfizm:** `content_type` + `content_id` zamiast osobnych kolumn/tabel. Brak FK na treść
  (MySQL nie zFK-uje do wielu tabel); spójność pilnuje aplikacja (walidacja przy tworzeniu, LEFT JOIN
  per typ w kolejce).
- **`reporter_id` / `resolved_by` ON DELETE SET NULL:** zgłoszenie i jego rozstrzygnięcie przeżywają
  usunięcie konta (RODO — jak `reviews.author_id`, `moderated_by`).
- **Dedup (A1):** brak unikalności w schemacie (status komplikuje). Egzekwowane w aplikacji:
  `create_report` odrzuca, gdy istnieje **otwarte** zgłoszenie `(reporter_id, content_type, content_id, status='open')`.
  Po domknięciu użytkownik może zgłosić ponownie (gdy treść znów zła).

**Bez zmian w `audit_log`** (reużycie istniejących akcji moderacyjnych; domknięcie zgłoszenia nieaudytowane).

---

## 3. Zgłaszanie (strona klienta)

### Powierzchnie z przyciskiem „Zgłoś"
- Strona oferty `/oferta/:id` (`OfferPage`).
- Strona wydarzenia `/wydarzenia/:slugId` (`EventDetailPage`).
- Karta opinii na powierzchniach publicznych: profil gospodarstwa `/gospodarstwo/:slugId` oraz opinie
  pod ofertą (komponent karty opinii publicznej).

### Dostępność
- Przycisk widoczny dla wszystkich; **niezalogowany** klik → przekierowanie na `/logowanie`
  (z `redirect` z powrotem do treści). Zalogowany → modal.
- **Właściciel nie zgłasza własnej treści** — przycisk ukryty, gdy zalogowany = właściciel
  (offer.seller_id / event.organizer_id / review.author_id). Backend dodatkowo broni (403/`api.reports.ownContent`).
- **Admin** (konto systemowe) nie zgłasza — przycisk ukryty (`forbidAdmin` na trasie).

### Modal zgłoszenia
Wspólny `forestModalHeaderStyles`. Pola: **select kategorii** (spam / oszustwo / treści obraźliwe /
wprowadza w błąd / inne) + **opcjonalny komentarz** (Textarea, max 500). Przycisk „Wyślij zgłoszenie"
aktywny po wyborze kategorii. Po sukcesie: toast `api.reports.created` („Dziękujemy, zgłoszenie przyjęte")
+ zamknięcie modala; przycisk „Zgłoś" przechodzi w stan „Zgłoszono" (lokalnie, do odświeżenia strony).

### Backend
`POST /api/reports` (`requireAuth` + `forbidAdmin`), body walidowane zod:
`{ contentType: 'offer'|'event'|'review', contentId: number, reason: <enum>, comment?: string(≤500) }`.
Logika `create_report`:
1. Walidacja istnienia treści w odpowiedniej tabeli (offer/event/review po `content_id`). Brak → `api.reports.contentNotFound`.
2. Ustalenie właściciela treści; jeśli `reporter_id == owner` → `api.reports.ownContent`.
3. Dedup: istnieje otwarte zgłoszenie tej pary → `api.reports.alreadyReported`.
4. INSERT zgłoszenia (status `open`).
Zwraca `ok('api.reports.created')`.

---

## 4. Kolejka admina (grupowana per treść)

### Pozycja nawigacji
Nowa pozycja `ADMIN_NAV_ITEMS`: `/admin/zgloszenia` (ikona `Flag`), z **plakietką liczby otwartych**
grup (treści z ≥1 otwartym zgłoszeniem). Liczbę dostarcza lekki endpoint (patrz niżej); odświeżana przy
wejściu do panelu.

### Widok
- **Grupowanie:** jeden wiersz na zgłoszoną treść `(content_type, content_id)` w wybranym statusie.
  Wiersz pokazuje: typ + tytuł/snippet treści + właściciel, **licznik zgłoszeń** w tym statusie,
  **rozkład powodów** (np. „5× oszustwo, 2× spam"), datę najnowszego zgłoszenia, status.
- **Filtr statusu:** Otwarte (domyślny) / Rozpatrzone / Odrzucone / Wszystkie. Treść z mieszanymi
  statusami (re-zgłoszona po domknięciu) pojawia się w grupie odpowiadającej statusowi jej zgłoszeń.
- **Paginacja kursorowa** (sort: najnowsze zgłoszenie grupy malejąco), wzór `list_users`/C.
- **Rozwinięcie wiersza:** lista pojedynczych zgłoszeń grupy (zgłaszający / „Użytkownik usunięty",
  powód, komentarz, data).
- **Treść niedostępna** (np. usunięta z innego powodu) → wiersz pokazuje „treść niedostępna"; admin może
  ją odrzucić/rozpatrzeć.

### Reakcja z wiersza
- **Akcje moderacyjne inline** — reużycie **istniejących** endpointów i klientów API (`api/moderation.ts`):
  - **Ukryj / Przywróć / Usuń** dla każdego typu: offer → `hideOffer`/`restoreOffer`/`adminDeleteOffer`
    (C1), event → `hideEventAdmin`/`restoreEventAdmin`/`adminDeleteEvent` (C2), review →
    `hideReview`/`restoreReview`/`adminDeleteReviews` (B1). Bez nowych endpointów moderacji.
  - **Edytuj** (link do istniejącej strony edycji admina) — tylko **offer** (`/admin/moderacja/oferty/:id/edycja`)
    i **event** (`/admin/moderacja/wydarzenia/:id/edycja`). Opinie nie mają edycji admina (B1: tylko
    ukryj/przywróć/usuń) — brak „Edytuj" dla review.
  - Akcje pokazujemy zależnie od stanu treści (ukryta → „Przywróć"; widoczna → „Ukryj"; zawsze „Usuń").
- **Domknięcie grupy (ręczne):** „Rozpatrzone" / „Odrzucone" → wszystkie **otwarte** zgłoszenia tej
  treści dostają wybrany status + `resolved_by = admin`, `resolved_at = NOW()`. Niezależne od akcji
  moderacyjnej (admin może ukryć i osobno domknąć, albo tylko domknąć/odrzucić).

### Backend (trasy, wszystkie `...adminOnly`)
- `GET /api/admin/reports?status=&cursor=&limit=` — grupowana lista. Implementacja: agregacja
  `GROUP BY content_type, content_id` z filtrem statusu (COUNT, rozkład powodów, MAX(created_at)),
  potem dociągnięcie metadanych treści per typ (batch po id z offers/events/reviews; brak → „niedostępna").
- `GET /api/admin/reports/:contentType/:contentId?status=` — pojedyncze zgłoszenia danej grupy (do rozwinięcia).
- `POST /api/admin/reports/resolve` — body `{ contentType, contentId, status: 'resolved'|'dismissed' }`;
  domyka otwarte zgłoszenia grupy.
- `GET /api/admin/reports/open-count` — `{ count }` = liczba grup `(content_type, content_id)` z ≥1
  otwartym zgłoszeniem (do plakietki nawigacji). Dedykowany endpoint (nie miksujemy z `/api/admin/me`).

### Auto-rozpatrzenie przy usunięciu treści
Istniejące `admin_delete_offer`, `admin_delete_event`, `admin_delete_reviews` rozszerzamy: po skutecznym
usunięciu treści ustawiają jej **otwarte** zgłoszenia na `resolved` (`resolved_by = admin`, `resolved_at = NOW()`)
— w tej samej transakcji co usunięcie. Jedyne „auto"; reszta domknięć ręczna.

---

## 5. Zasady globalne panelu (z planu ogólnego)
- Admin = konto systemowe; trasy panelu przez `...adminOnly`; zgłaszanie przez `requireAuth` + `forbidAdmin`.
- Konwencje CLAUDE.md: arrow functions; testy w `__test/`; i18n (klucze `reports.*`/`admin.reports.*`/`api.reports.*`);
  modale w `forestModalHeaderStyles`; logika w hookach, widok w komponentach; surowy SQL przez pulę mysql2;
  commity robi autor ręcznie.

## 6. Migracja dev (do wykonania przez autora)
```sql
CREATE TABLE reports ( … );  -- pełna definicja z sekcji 2
```
Bez zmian w `audit_log`.

## 7. Testy (zakres do pokrycia w planie)
- `create_report`: tworzy zgłoszenie; dedup (drugie otwarte → błąd); blok własnej treści; nieistniejąca
  treść → błąd; po domknięciu można zgłosić ponownie.
- Grupowana lista: poprawny COUNT + rozkład powodów per treść; filtr statusu; kursor; treść niedostępna.
- `resolve_reports`: domyka tylko otwarte zgłoszenia danej grupy, ustawia resolver/resolved_at.
- Auto-rozpatrzenie: `admin_delete_*` zamyka otwarte zgłoszenia usuniętej treści (w transakcji).
- Guardy: `/api/reports` odrzuca niezalogowanego i admina; `/api/admin/reports/*` odrzuca nie-admina (403).
- Front: przycisk „Zgłoś" (gość → redirect; właściciel → ukryty); modal wysyła poprawny payload;
  kolejka renderuje grupy + licznik + rozwinięcie; plakietka liczby otwartych.

---

## 8. Dekompozycja na fazy (wstępna — domknięcie w planie)
1. **Backend rdzeń:** tabela `reports` + `create_report` + `POST /api/reports`.
2. **Backend kolejka:** grupowana lista + pojedyncze zgłoszenia grupy + `resolve_reports` + open-count
   + auto-rozpatrzenie w `admin_delete_*`.
3. **Front klient:** przycisk „Zgłoś" + modal + api/reports (oferta, wydarzenie, opinia).
4. **Front admin:** pozycja nawigacji + plakietka + strona kolejki (grupy, filtr, rozwinięcie, domknięcie,
   skrót do moderacji).

Zob. spec C (`2026-06-23-panel-admina-02c-moderacja-tresci-design.md`) i B1
(`2026-06-25-panel-admina-02b1-moderacja-opinii-design.md`) — narzędzia moderacyjne reużywane jako reakcja.
