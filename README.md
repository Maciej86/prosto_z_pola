# Targowo (targowo.pl)

> Marka: **Targowo** (targowo.pl), decyzja z 19.10.2026. Wcześniej robocza nazwa „Prosto z Pola”,
> która zostaje tylko w nazwach technicznych (baza `prosto_z_pola_dev`, konta testowe `@prostozpola.local`).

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

## Konta testowe (dev)

Przykładowe dane (rolnicy z ofertami + klienci) wgrasz **jedną komendą** — przydatne tuż po
sklonowaniu repo i wykonaniu `schema.sql`:

```bash
npm --prefix backend run db:seed         # dodaje konta + oferty + zdjęcia (idempotentnie)
# albo czysta baza demo (kasuje wszystkie konta nie-admin i ich dane):
npm --prefix backend run db:seed:fresh
```

> Skrypt jest **idempotentny** — można uruchamiać wielokrotnie (usuwa tylko własne konta seeda po
> e‑mailu i wstawia od nowa). Zdjęcia ofert leżą w repo (`backend/db/seed-assets/`) i są kopiowane
> do `backend/upload/seed/`. Konfliktów ID nie ma (ID są AUTO_INCREMENT, a URL‑e zdjęć stałe).

Dane do logowania zasianych kont. **Hasło wszystkich:** `!Q2w3e4r`. Konta są **zweryfikowane**
(można od razu się zalogować). Oferty mają geolokalizację w **okolicy Nowego Tomyśla** (powiat
nowotomyski, woj. wielkopolskie).

**Rolnicy** — każdy ma pełny profil (gospodarstwo, opis, lokalizacja pola) i **1 aktywne ogłoszenie ze zdjęciami:**

| E‑mail (login) | Nick | Gospodarstwo | Ogłoszenie |
|---|---|---|---|
| `truskawki@prostozpola.local` | TruskawkowePole | Gospodarstwo Truskawkowe Pole | Truskawki prosto z pola — odmiana Honeoye |
| `czeresnia@prostozpola.local` | SadBurlat | Sad Czereśniowy Burlat | Czereśnie Burlat z sadu |
| `jablka@prostozpola.local` | JablkowySad | Sad Jabłkowy Wytomyśl | Jabłka jesienne — wprost z sadu |
| `miod@prostozpola.local` | PasiekaSowa | Pasieka Sowa | Miód wielokwiatowy z własnej pasieki |

**Klienci** (do testów rezerwacji i opinii):

| E‑mail (login) | Nick |
|---|---|
| `klient1@prostozpola.local` | KlientAnna |
| `klient2@prostozpola.local` | KlientMarek |
| `klient3@prostozpola.local` | KlientZofia |
| `klient4@prostozpola.local` | KlientPiotr |
| `klient5@prostozpola.local` | KlientEwa |

> Dane czysto deweloperskie (baza `prosto_z_pola_dev`). Pierwotne konta `tester@` / `klient@prostozpola.local`
> opisuje `CLAUDE.md`. Po resecie bazy ze `schema.sql` seed trzeba odtworzyć ręcznie.

## Przydatne komendy

| Komenda | Działanie |
|---|---|
| `npm run dev` | backend + frontend naraz (z korzenia) |
| `npm run install:all` | instalacja zależności we wszystkich pakietach |
| `docker compose -f backend/docker-compose.yml up -d` | start Mailpita (skrzynka e‑mail) — panel `:8030` |
| `docker compose -f backend/docker-compose.yml stop` | zatrzymanie Mailpita |
| `npm --prefix backend run db:ping` | test połączenia z bazą MySQL |
| `npm --prefix backend run db:seed` | wgranie przykładowych danych (konta + oferty + zdjęcia) |
| `npm --prefix backend run db:seed:fresh` | jw., ale najpierw czyści bazę (tylko adminy zostają) |
| `npm --prefix backend run dev` | sam backend |
| `npm --prefix frontend run dev` | sam frontend |

## Dokumentacja warstw

Każda warstwa ma własny README opisujący strukturę folderów i szczegóły:

- [`backend/README.md`](backend/README.md) — struktura backendu + **pełny opis bazy** (tabele i kolumny) + **logowanie/sesje (JWT)** i co siedzi w ciasteczku.
- [`frontend/README.md`](frontend/README.md) — struktura frontu + konwencje.
- [`docs/plan-mvp.md`](docs/plan-mvp.md) — plan MVP, konwencje i decyzje projektowe.
