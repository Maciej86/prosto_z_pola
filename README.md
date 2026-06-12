# Prosto z Pola

Aplikacja ogłoszeń rolniczych — rolnicy wystawiają produkty (warzywa, owoce, miód…)
do sprzedaży **prosto z pola**, z pominięciem pośredników. Klienci przeglądają oferty
w okolicy, a samą transakcję realizują offline u rolnika.

> Aplikacja **nie prowadzi sprzedaży ani płatności** — to katalog ogłoszeń + luźne
> rezerwacje (potwierdzane kodem QR) i społecznościowa reputacja rolników.

## Stack

| Warstwa | Technologia |
|---|---|
| Frontend | React + Vite + Mantine + TypeScript |
| Backend | Express + mysql2 (surowy SQL) + TypeScript |
| Baza | MySQL 8 (utf8mb4) |
| Auth | JWT: access token w pamięci frontu + refresh w ciasteczku `httpOnly` (rotacja) |

## Struktura

```
.
├── theme/      # statyczne szablony HTML/CSS (baza pod komponenty React)
├── backend/    # API: Express + mysql2 + TypeScript  → http://localhost:4000
│   ├── db/schema.sql   # schemat bazy
│   └── src/            # config, pula DB, serwer
├── frontend/   # SPA: React + Vite + Mantine + TS    → http://localhost:5175
└── package.json        # skrypty uruchamiające oba naraz (concurrently)
```

## Szybki start

```bash
# 1. Konfiguracja połączenia z bazą
cp backend/.env.example backend/.env     # uzupełnij dane do MySQL

# 2. Schemat bazy (jednorazowo)
mysql -u root -p prosto_z_pola_dev < backend/db/schema.sql

# 3. Instalacja zależności (root + backend + frontend)
npm run install:all

# 4. Uruchomienie backendu i frontendu JEDNĄ komendą
npm run dev
```

`npm run dev` (z korzenia repo) startuje równolegle oba serwery przez `concurrently`:

- **back** → http://localhost:4000 (Express, auto-reload)
- **front** → http://localhost:5175 (Vite + React)

`Ctrl+C` zatrzymuje oba (`--kill-others`).

## Przydatne komendy

| Komenda | Działanie |
|---|---|
| `npm run dev` | backend + frontend naraz (z korzenia) |
| `npm run install:all` | instalacja zależności we wszystkich pakietach |
| `npm --prefix backend run db:ping` | test połączenia z bazą MySQL |
| `npm --prefix backend run dev` | sam backend |
| `npm --prefix frontend run dev` | sam frontend |

## Dokumentacja warstw

Każda warstwa ma własny README opisujący strukturę folderów i szczegóły:

- [`backend/README.md`](backend/README.md) — struktura backendu + **pełny opis bazy** (tabele i kolumny) + **logowanie/sesje (JWT)** i co siedzi w ciasteczku.
- [`frontend/README.md`](frontend/README.md) — struktura frontu + konwencje.
- [`docs/plan-mvp.md`](docs/plan-mvp.md) — plan MVP, konwencje i decyzje projektowe.
