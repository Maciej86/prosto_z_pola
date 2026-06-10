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
| Auth | JWT (access + refresh) |

## Struktura

```
.
├── theme/      # statyczne szablony HTML/CSS (baza pod komponenty React)
└── backend/    # API: Express + mysql2 + TypeScript
    ├── db/schema.sql   # schemat bazy
    └── src/            # config, pula DB, serwer
```

## Uruchomienie backendu

```bash
cd backend
cp .env.example .env        # uzupełnij dane do MySQL
npm install
npm run db:ping             # test połączenia z bazą
npm run dev                 # serwer z auto-reloadem (http://localhost:4000)
```

Schemat bazy wgrasz poleceniem:

```bash
mysql -u root -p prosto_z_pola_dev < backend/db/schema.sql
```
