# Panel administratora — spec ogólny (parasolowy)

**Data:** 2026-06-22
**Status:** zatwierdzony spec ogólny; każdy moduł dostanie osobny spec szczegółowy → plan implementacji
**Projekt:** Prosto z Pola

---

## 1. Cel i sens

Panel administratora daje właścicielowi aplikacji narzędzia do utrzymania porządku
w katalogu i społeczności — **bez ingerowania w transakcje** (których w aplikacji
i tak nie ma; to katalog ogłoszeń + kojarzenie stron).

Ten dokument jest **specem ogólnym**: opisuje sens, zasady i listę modułów panelu.
Z niego wyprowadzimy **plan ogólny** (lista punktów). Następnie każdy punkt dostanie
własny cykl: szczegółowy spec → plan implementacji → implementacja.

## 2. Zasady (wpływają na cały projekt)

- **Admin = konto systemowe.** Konto admina **nie**:
  - wystawia ofert,
  - robi rezerwacji,
  - organizuje wydarzeń,
  - wystawia opinii ani ocen (kciuk w górę / w dół).

  Wymuszane **dwustronnie**:
  - **backend** — guardy odrzucają takie akcje dla roli `admin` (403),
  - **frontend** — te elementy UI w ogóle nie istnieją dla admina.

- **Admin powstaje wyłącznie przez nadanie roli.**
  - **Pierwszy admin (bootstrap)** — ręcznym `UPDATE users SET role = 'admin' WHERE …`
    w bazie. Nie da się (i nie powinno się dać) urodzić admina z aplikacji.
  - **Kolejnych** mianuje istniejący admin z panelu (zmiana roli na liście użytkowników).
  - **Rejestracja nadal nie pozwala założyć admina** — walidacja przyjmuje tylko
    `farmer` / `customer` (już tak działa, `backend/src/config/schemas.ts`).

- **Każda akcja admina trafia do `audit_log`** (kto, kogo, co, kiedy). Korzystamy
  z istniejącego mechanizmu `writeAudit` (`backend/src/lib/audit.ts`); dołożymy nowe
  typy akcji do ENUM `audit_log.action` (np. `block`, `unblock`, `role_change`,
  `system_message`, oraz akcje moderacji).

- **Bezpieczniki przed samookaleczeniem:**
  - admin **nie może** zablokować / usunąć / zdegradować **samego siebie**,
  - **nie można** usunąć / zdegradować **ostatniego admina** — w systemie zawsze
    musi zostać co najmniej jeden admin.

## 3. Moduły i kolejność (szkielet planu ogólnego)

| # | Moduł | Zakres (skrót — szczegóły w osobnym specu) |
|---|-------|--------------------------------------------|
| **0** | **Fundament** | Rola admin w pełnym obiegu, middleware `requireAdmin`, layout `/admin` (wzór: panel rolnika), guard `RequireAdmin` na froncie, przekierowanie admina po logowaniu, blokada akcji systemowych dla admina, klucz i18n `admin.*`. **Baza pod całą resztę.** |
| **1** | **Użytkownicy** | Lista (filtr po roli, szukajka), **blokowanie / odblokowanie**, **usuwanie konta** (przez istniejący, zgodny z RODO mechanizm anonimizacji), **nadawanie / odbieranie roli admin**. |
| **2** | **Moderacja treści** | Podgląd i ukrywanie / usuwanie nieodpowiednich **ofert, wydarzeń, opinii** (np. obraźliwy komentarz). Reakcja na „złe treści" w katalogu publicznym. |
| **3** | **Wiadomości systemowe** | Broadcast (wszyscy / tylko klienci / tylko rolnicy) + indywidualnie do użytkownika. Wymaga nowej tabeli oraz **skrzynki odbiorczej** u użytkownika. Największy moduł. |
| **4** | **Audit log** | Przeglądarka zdarzeń z filtrami (akcja, użytkownik, czas) — diagnostyka i śledzenie nadużyć. |
| **5** | **Statystyki** | Na koniec — liczby użytkowników / ofert / rezerwacji / wydarzeń, trendy. Dokładny zakres dopniemy w osobnym specu. |

**Kolejność:** moduł **0 musi być pierwszy** (cała reszta na nim stoi). Następnie 1
(najbardziej potrzebny i samodzielny), dalej 2, 3, 4, a 5 na końcu.

## 4. Sprawy przekrojowe (wspólne dla modułów)

### 4.1 Blokada konta
- Do tabeli `users` dodamy kolumnę `blocked_at` (`DATETIME NULL`; NULL = aktywne).
- Zablokowany użytkownik **nie zaloguje się**, a jego aktywny **refresh-token zostaje
  unieważniony** (wylatuje z trwającej sesji).
- Jego oferty / wydarzenia **znikają z katalogu publicznego** na czas blokady.
- Dokładną mechanikę (co dokładnie znika, komunikaty) dopniemy w specu modułu „Użytkownicy".

### 4.2 Usuwanie konta przez admina
- **Nie tworzymy nowego mechanizmu kasowania.** Używamy istniejącej logiki
  `delete_account` (`backend/src/query/users/delete_account.ts`): anonimizacja maila,
  tombstone wiadomości / opinii, wpis w audit przeżywa twarde usunięcie.
- To ta sama ścieżka, której używa użytkownik usuwając się sam → spójność i zgodność
  z RODO za darmo.

### 4.3 Layout, modale i i18n
- Panel `/admin` powstaje wg sprawdzonego wzoru **panelu rolnika** (AppShell +
  nawigacja boczna + dolny pasek na mobile).
- Wszystkie teksty pod **jednym kluczem głównym i18n `admin.*`**
  (`frontend/src/core/locale/locale.ts`), zgodnie z CLAUDE.md.
- Modale w jednym wspólnym **zielonym stylu** (`forestModalHeaderStyles`), zgodnie z CLAUDE.md.
- Logika oddzielona od widoku przez custom hooki (`useCosTam`), zgodnie z CLAUDE.md.

## 5. Wejście i nawigacja admina
- Po zalogowaniu admin **ląduje od razu w `/admin`** (własny, dedykowany layout).
- Brak nagłówka / nawigacji klienta i rolnika.
- Admin może podejrzeć katalog publiczny (jest dostępny dla każdego), ale **nie ma
  funkcji klienta** (rezerwacje, opinie, wiadomości jako użytkownik).

## 6. Co świadomie pomijamy (na teraz)
- Zarządzanie słownikami (kategorie / jednostki) z poziomu panelu — na razie seed w bazie.
- Rozbudowane statystyki / wykresy — moduł 5 zaczniemy od podstawowych liczb.

## 7. Następny krok
Z tego speca powstaje **plan ogólny** — lista punktów odpowiadająca modułom 0–5.
Każdy punkt będzie potem osobno: szczegółowy spec → plan implementacji.
