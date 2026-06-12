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

## Mailpit — lokalna skrzynka e‑mail (weryfikacja konta)

Rejestracja wysyła **mail z linkiem potwierdzającym adres**. Lokalnie **nic nie wychodzi
w świat** — maile łapie **Mailpit** (fałszywy serwer SMTP z panelem w przeglądarce). Bez niego
nie dokończysz ścieżki rejestracja → weryfikacja → logowanie.

```bash
# w folderze backend/ (docker-compose.yml jest tam)
cd backend
docker compose up -d        # podnosi Mailpita w tle
docker compose ps           # powinno być: pzp_mailpit ... Up (healthy)
```

- **Panel (skrzynka):** http://localhost:8030
- **SMTP (tu trafiają maile z backendu):** `localhost:1030` — zgodne z `SMTP_PORT` w `backend/.env`
- Zatrzymanie: `docker compose stop` (dane znikają przy `docker compose down`).

**Jak przejść weryfikację:** zarejestruj konto → otwórz panel **http://localhost:8030** → kliknij
link w mailu „Potwierdź swój adres…" → strona `/verify` potwierdzi adres i przerzuci na logowanie.

> ⚠️ **Mailpit wymaga uruchomionego Docker Desktop** (z włączoną integracją WSL). Jeśli
> `localhost:8030` nie odpowiada, to najczęściej znaczy, że Docker Desktop nie jest włączony —
> uruchom go i powtórz `docker compose up -d`.
>
> **Bez Dockera** (awaryjnie): pobierz pojedynczą binarkę z
> [github.com/axllent/mailpit](https://github.com/axllent/mailpit) i uruchom
> `mailpit --smtp 127.0.0.1:1030 --listen 127.0.0.1:8030` — ten sam panel na `:8030`.

## Przydatne komendy

| Komenda | Działanie |
|---|---|
| `npm run dev` | backend + frontend naraz (z korzenia) |
| `npm run install:all` | instalacja zależności we wszystkich pakietach |
| `docker compose -f backend/docker-compose.yml up -d` | start Mailpita (skrzynka e‑mail) — panel `:8030` |
| `docker compose -f backend/docker-compose.yml stop` | zatrzymanie Mailpita |
| `npm --prefix backend run db:ping` | test połączenia z bazą MySQL |
| `npm --prefix backend run dev` | sam backend |
| `npm --prefix frontend run dev` | sam frontend |

## Dokumentacja warstw

Każda warstwa ma własny README opisujący strukturę folderów i szczegóły:

- [`backend/README.md`](backend/README.md) — struktura backendu + **pełny opis bazy** (tabele i kolumny) + **logowanie/sesje (JWT)** i co siedzi w ciasteczku.
- [`frontend/README.md`](frontend/README.md) — struktura frontu + konwencje.
- [`docs/plan-mvp.md`](docs/plan-mvp.md) — plan MVP, konwencje i decyzje projektowe.
