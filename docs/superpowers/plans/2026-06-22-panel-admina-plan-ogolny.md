# Panel administratora — plan ogólny (mapa drogowa)

> **Uwaga:** to jest **plan ogólny**, nie szczegółowy plan implementacji.
> Każdy punkt (moduł) poniżej dostanie osobny cykl: **szczegółowy spec → plan
> implementacji (z krokami TDD) → implementacja**. Tu ustalamy tylko zakres,
> kolejność i zależności między punktami.

**Spec źródłowy:** `docs/superpowers/specs/2026-06-22-panel-admina-design.md`
**Data:** 2026-06-22

---

## Cel

Zbudować panel administratora („konto systemowe") do utrzymania porządku w katalogu
i społeczności: zarządzanie użytkownikami, moderacja treści, wiadomości systemowe,
podgląd audit logu i (na końcu) statystyki.

## Zasady globalne (obowiązują w każdym punkcie)

- **Admin = konto systemowe** — nie wystawia ofert, nie rezerwuje, nie organizuje
  wydarzeń, nie ocenia/komentuje. Wymuszane na backendzie (guard 403) i froncie (brak UI).
- **Admina tworzy się tylko przez nadanie roli** (bootstrap ręczny w bazie; kolejni
  z panelu). Rejestracja nie zakłada admina.
- **Każda akcja admina → `audit_log`** (przez `writeAudit`).
- **Bezpieczniki:** admin nie tknie samego siebie; nigdy nie usuwamy/degradujemy
  ostatniego admina.
- **Konwencje CLAUDE.md:** arrow functions; testy w `__test/`; i18n pod kluczem
  `admin.*`; modale w `forestModalHeaderStyles`; logika w hookach, widok w komponentach;
  surowy SQL przez pulę mysql2 (bez ORM); commity robi autor ręcznie.

---

## Punkt 0 — Fundament *(musi być pierwszy; reszta na nim stoi)*

**Cel:** szkielet panelu i pełny obieg roli admin — bez modułów funkcjonalnych.

**Zakres:**
- Backend: middleware `requireAdmin` (analogicznie do `requireFarmer`), nowy router
  `/api/admin` (na razie minimalny, np. „kim jestem / podsumowanie panelu").
- Backend: upewnić się, że guardy akcji systemowych (oferty, rezerwacje, wydarzenia,
  opinie, oceny) odrzucają rolę `admin`.
- Frontend: guard `RequireAdmin`, layout `/admin` wg wzoru panelu rolnika (AppShell +
  nawigacja + dolny pasek mobile), przekierowanie admina po logowaniu prosto do `/admin`.
- Frontend: nawigacja panelu z pustymi/placeholder zakładkami pod kolejne moduły.
- i18n: założenie klucza głównego `admin.*`.

**Zależności:** brak (start).
**Zależą od niego:** wszystkie kolejne punkty.
**Następny krok:** osobny szczegółowy spec → plan implementacji.

---

## Punkt 1 — Użytkownicy

**Cel:** zarządzanie kontami z panelu.

**Zakres:**
- Lista użytkowników: filtr po roli, wyszukiwarka, paginacja (wzór: `usePaginatedList`).
- Blokowanie / odblokowanie konta (kolumna `users.blocked_at`; unieważnienie
  refresh-tokenów; ukrycie ofert/wydarzeń zablokowanego z katalogu publicznego).
- Usuwanie konta przez admina — przez istniejący `delete_account` (RODO, anonimizacja).
- Nadawanie / odbieranie roli admin (z bezpiecznikami z zasad globalnych).
- Wszystkie akcje → `audit_log` (nowe akcje: `block`, `unblock`, `role_change`).

**Zależności:** Punkt 0.
**Następny krok:** osobny szczegółowy spec → plan implementacji.

---

## Punkt 2 — Moderacja treści

**Cel:** reagowanie na nieodpowiednie treści w katalogu publicznym.

**Zakres:**
- Podgląd ofert / wydarzeń / opinii z perspektywy admina.
- Ukrywanie / usuwanie nieodpowiednich treści (oferta, wydarzenie, komentarz opinii).
- Wykorzystać istniejące mechanizmy ukrywania (`offers.archived_*`, `events.hidden_at`)
  tam, gdzie pasują; gdzie nie — dprecyzować w specu modułu.
- Akcje → `audit_log` (nowe akcje moderacji).

**Zależności:** Punkt 0.
**Następny krok:** osobny szczegółowy spec → plan implementacji.

---

## Punkt 3 — Wiadomości systemowe *(największy moduł)*

**Cel:** komunikaty od administracji do użytkowników.

**Zakres:**
- Wysyłka: broadcast do wszystkich / tylko klientów / tylko rolników + indywidualnie
  do konkretnego użytkownika.
- Nowa tabela na wiadomości systemowe + **skrzynka odbiorcza** u użytkownika
  (lista + oznaczanie przeczytanych; wskaźnik nieprzeczytanych).
- Decyzja architektoniczna do podjęcia w specu modułu: osobny system powiadomień
  vs. rozszerzenie istniejącego `messages`/`conversations`.
- Akcje → `audit_log` (akcja `system_message`).

**Zależności:** Punkt 0 (i znajomość modelu użytkowników z Punktu 1).
**Następny krok:** osobny szczegółowy spec → plan implementacji.

---

## Punkt 4 — Podgląd audit logu

**Cel:** wgląd w historię zdarzeń do diagnostyki i śledzenia nadużyć.

**Zakres:**
- Przeglądarka `audit_log` z filtrami (akcja, użytkownik, zakres czasu), paginacja.
- Czytelna prezentacja `data_before` / `data_after` (JSON) i kontekstu (IP, user-agent).

**Zależności:** Punkt 0 (najsensowniejszy po 1–3, gdy log ma już wpisy admina).
**Następny krok:** osobny szczegółowy spec → plan implementacji.

---

## Punkt 5 — Statystyki *(na końcu)*

**Cel:** podstawowy obraz liczbowy aplikacji.

**Zakres (wstępny, dopniemy w specu):**
- Liczby: użytkownicy (wg roli), oferty (wg statusu), rezerwacje (wg statusu), wydarzenia.
- Proste trendy w czasie (np. rejestracje / nowe oferty w ostatnim okresie).
- Wykresy i zaawansowane metryki — dopiero jeśli będą potrzebne.

**Zależności:** Punkt 0.
**Następny krok:** osobny szczegółowy spec → plan implementacji.

---

## Kolejność realizacji

```
0 (Fundament)
   → 1 (Użytkownicy)
      → 2 (Moderacja)
         → 3 (Wiadomości systemowe)
            → 4 (Audit log)
               → 5 (Statystyki)
```

Punkt 0 jest twardo pierwszy. Kolejność 1–5 to rekomendacja wg wartości i zależności —
można ją korygować, ale każdy punkt zaczynamy od jego własnego szczegółowego specu.
