<div align="center">

# 🌾 Targowo

**Ogłoszenia rolników „prosto z pola”: świeże zbiory z okolicy, bez pośredników.**

`eksperyment z Claude Code` · `status: MVP w fazie rozwoju` · `full-stack: React + Node.js + MySQL`

</div>

> [!NOTE]
> **To eksperyment z Claude Code.** Sprawdzam, jak Claude Code pisze kod, gdy dostaje dużą swobodę.
> Ode mnie pochodzą pomysł, zasady produktu, wybór technologii i ogólne konwencje. Cały kod napisał Claude Code
> i to on decydował o szczegółach implementacji. Nie robiłem pełnego przeglądu kodu, więc traktuj to repozytorium
> jako zapis eksperymentu, a nie przykład mojego stylu programowania.

<p align="center">
  <img src="docs/screenshots/katalog.png" width="49%" alt="Katalog ofert z filtrami">
  <img src="docs/screenshots/oferta.png" width="49%" alt="Strona oferty z mapą odbioru">
</p>
<p align="center">
  <img src="docs/screenshots/gospodarstwo.png" width="49%" alt="Profil gospodarstwa">
  <img src="docs/screenshots/panel-oferty.png" width="49%" alt="Panel rolnika: lista ofert">
</p>

---

## O projekcie

Rolnicy narzekają na niskie ceny w skupach, a klienci chcą kupować lokalne produkty taniej niż w sklepie.
**Targowo** łączy obie strony:

- **rolnik** wystawia ofertę: co sprzedaje, gdzie (adres i pinezka pola na mapie), w jakiej cenie i jak odbierać
  (gotowe w skrzynkach albo samozbiór),
- **klient** przegląda oferty w okolicy, rezerwuje i odbiera towar bezpośrednio u rolnika.

Aplikacja świadomie **nie prowadzi sprzedaży ani płatności**. To katalog ogłoszeń z luźnymi rezerwacjami,
a transakcja odbywa się na miejscu.

## Funkcje

**Dla klientów**
- katalog ofert z wyszukiwarką, filtrami (kategoria, sposób odbioru) i sortowaniem
- mapa ofert w okolicy (Leaflet / OpenStreetMap), wyszukiwanie po miejscowości lub geolokalizacji
- rezerwacje potwierdzane przez rolnika, odbiór przez **kod QR** skanowany telefonem
- ulubione, wiadomości do rolnika, oceny rolników (kciuk w górę / w dół z komentarzem)
- wydarzenia lokalne z zapisami uczestników

**Dla rolników**
- panel konta: oferty, rezerwacje, wiadomości, opinie, wydarzenia, lokalizacja gospodarstwa
- cykl życia oferty: szkic → zaplanowana (**automatyczna publikacja** o zadanej porze) → aktywna → archiwum
- zdjęcia ofert z automatyczną obróbką (Sharp)

**Dla administratora**
- moderacja ofert, wydarzeń i opinii, zgłoszenia od użytkowników, komunikaty do wszystkich
- statystyki i **własna analityka** bez zewnętrznych narzędzi śledzących
- dziennik zdarzeń (audit log), który przetrwa usunięcie konta
- narzędzia marketingowe z AI: studio treści, asystent odpowiedzi, radar lokalnych wydarzeń

## Ciekawsze rozwiązania techniczne

| Obszar | Rozwiązanie |
|---|---|
| **Uwierzytelnianie** | JWT: krótkotrwały access token tylko w pamięci frontu, refresh token w ciasteczku `httpOnly` + `SameSite=Strict` z rotacją |
| **Prywatność (RODO)** | minimalizacja danych od pierwszego dnia: bez imion, nazwisk i telefonów w bazie, tylko nick i nazwa gospodarstwa; analityka z dziennymi solami trzymanymi wyłącznie w pamięci procesu |
| **SEO** | prerender stron landingowych do statycznego HTML (React SSR w Vite), żeby Google i podglądy linków widziały pełną treść |
| **Zadania w tle** | `node-cron`: publikacja zaplanowanych ofert, zamykanie wygasłych, sprzątanie osieroconych zdjęć, czyszczenie analityki |
| **Baza danych** | MySQL bez ORM: surowy SQL przez `mysql2`, walidacja wejścia schematami `zod` |
| **Testy** | ponad 140 plików testów: Vitest i Testing Library (front), Vitest (API) |
| **i18n** | wszystkie teksty interfejsu przez `i18next` |

## Stack

**Frontend:** React, TypeScript, Vite, Mantine, React Router, i18next, Leaflet, Recharts, TipTap
**Backend:** Node.js, Express, TypeScript, MySQL (`mysql2`), JWT, Zod, Multer + Sharp, node-cron, Nodemailer, Winston
**Testy i narzędzia:** Vitest, Testing Library, ESLint, Docker (Mailpit do lokalnych e-maili)

## Uruchomienie lokalne

```bash
cp backend/.env.example backend/.env           # dane do MySQL
mysql -u root -p prosto_z_pola_dev < backend/db/schema.sql
npm run install:all
npm --prefix backend run db:seed               # przykładowi rolnicy, oferty i klienci
npm run dev                                    # front: http://localhost:5175 · API: http://localhost:4000
```

Pełna instrukcja (Mailpit, konta testowe, wszystkie komendy): **[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)**.

## Dokumentacja

- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): uruchomienie, konta testowe, komendy
- [backend/README.md](backend/README.md): struktura API, opis bazy, logowanie i sesje
- [frontend/README.md](frontend/README.md): struktura frontu i konwencje
- [docs/plan-mvp.md](docs/plan-mvp.md): plan MVP i decyzje projektowe

## Autor

**Maciej Rościszewski**: Front-End Developer · [GitHub](https://github.com/Maciej86)
