# CLAUDE.md — Targowo (targowo.pl)

Wytyczne dla Claude Code przy pracy nad tym projektem. Czytaj na początku każdej sesji.

## O co chodzi w projekcie (sens)

**Targowo** (targowo.pl; do 19.10.2026 robocza nazwa „Prosto z Pola”) to aplikacja ogłoszeń rolniczych. W Polsce rolnicy narzekają na niskie
ceny w skupach, a część z nich sprzedaje produkty (jabłka, ziemniaki, miód…) **prosto z pola**,
taniej niż w sklepie, bo pomijają wszystkich pośredników.

Aplikacja kojarzy dwie strony:
- **Rolnik** wystawia ofertę: co sprzedaje, gdzie (adres pola + pinezka na mapie), w jakiej cenie,
  zdjęcia, oraz **sposób odbioru** — czy towar jest już w skrzynkach, czy klient zbiera sam z pola.
- **Klient** przegląda oferty w okolicy i kupuje polskie produkty bezpośrednio od rolnika.

### Zasady produktu (ważne — wpływają na cały model)

- **Aplikacja NIE prowadzi sprzedaży ani płatności.** To katalog ogłoszeń + kojarzenie.
  Transakcja kupna-sprzedaży odbywa się **offline u rolnika** (gotówka/BLIK na miejscu).
- **Przeglądanie ofert jest publiczne** — klient nie musi mieć konta, żeby oglądać.
- **Konto wymagane tylko dla:** rolnika (wystawia oferty) oraz klienta, który chce zrobić **rezerwację**.
- **Luźna rezerwacja** — klient rezerwuje, rolnik potwierdza/odrzuca. Potwierdzenie odbioru
  przez **kod QR** (klient pokazuje, rolnik skanuje). Brak numerów telefonu w bazie.
- **Reputacja społecznościowa** zamiast formalnej weryfikacji: zalogowani użytkownicy oceniają
  rolnika **kciukiem w górę / w dół** (+ opcjonalny komentarz), żeby ostrzegać przed oszustami.
- **Minimalizacja danych (RODO):** żadnych imion/nazwisk ani NIP w MVP — tylko `display_name`
  (nick) i `farm_name`. Audit log przeżywa twarde usunięcie konta (email anonimizowany).
- **Oferta ma cykl życia:** szkic → zaplanowana (auto-publikacja przez `node-cron`) → aktywna →
  zarchiwizowana (przywracalna) / zakończona. Rolnik sam dodaje i sam usuwa (twardo lub archiwizacja).

## Stack

| Warstwa | Technologia |
|---|---|
| Frontend | React + Vite + **Mantine** + TypeScript |
| Backend | Express + **mysql2** (surowy SQL, BEZ ORM) + TypeScript |
| Baza | MySQL 8 (utf8mb4_unicode_ci) — baza `prosto_z_pola_dev` |
| Auth | **JWT**: access (~15 min) + refresh (dłuższy); refresh w cookie `httpOnly`/`SameSite=Strict`, access w pamięci frontu; `jsonwebtoken` + `bcrypt`/`argon2` |

## Struktura repo

```
theme/      # statyczne szablony HTML/CSS (estetyka editorial/organic — baza pod komponenty React)
backend/    # Express + mysql2 + TS
  db/schema.sql        # schemat bazy (8 tabel: users, categories, offers, photos,
  src/                 #   reservations, reviews, refresh_tokens, audit_log)
    config/env.ts      # walidacja zmiennych środowiskowych
    db/pool.ts         # pula mysql2
    server.ts          # Express + /health
frontend/   # (jeszcze nie istnieje) Vite + React + Mantine + TS
```

Nazwy tabel i kolumn w bazie są **po angielsku**; treść danych (np. nazwy kategorii) po polsku.

---

## Konto testowe (dev)

Do testów logowania używaj stałego konta (zamiast zakładać nowe przy każdym teście):

**Konto rolnika:**
- **E-mail (login):** `tester@prostozpola.local`
- **Hasło:** `Tester123!`
- **Rola:** `farmer` · displayName „Tester" · farmName „Gospodarstwo Testowe" · zweryfikowane.

**Konto klienta:**
- **E-mail (login):** `klient@prostozpola.local`
- **Hasło:** `Klient123!`
- **Rola:** `customer` · displayName „Klient Testowy" · bez `farm_name` · zweryfikowane.

To konto lokalne/dev (baza `prosto_z_pola_dev`), hasło celowo proste. Jeśli logowanie zwróci
`emailNotVerified`, przywróć: `UPDATE users SET email_verified_at = NOW() WHERE email = 'tester@prostozpola.local';`.
Jeśli konto zniknie (reset bazy ze `schema.sql`), załóż je ponownie tymi samymi danymi. Po teście
resetu hasła wróć hasłem do `Tester123!` albo używaj nowego.

---

## Jak pracować z autorem (WAŻNE)

- **Autor jest frontendowcem.** Zagadnienia **backendowe trzeba tłumaczyć szerzej** — nie zakładaj
  wiedzy o SQL, Express, JWT, procesach serwerowych, bezpieczeństwie itp. Wyjaśniaj *dlaczego*,
  pokazuj kontekst i konsekwencje, a nie tylko *jak*.
- Odpowiadaj po polsku.
- **Git: nie commituj i nie pushuj.** Wszystkie commity oraz push robi autor **ręcznie, po
  sprawdzeniu kodu.** Nie wykonuj `git commit` ani `git push` — najwyżej przygotuj zmiany w plikach
  i opisz, co zostało zmienione. Komendy gitowe odpalaj tylko na wyraźną, jednorazową prośbę.

## Konwencje kodu (przestrzegaj zawsze)

- **Funkcje strzałkowe** — pisz funkcje jako arrow functions (`const fn = () => {}`), nie
  `function fn() {}`. Dotyczy backendu i frontendu.
- **Pliki testowe trzymamy w folderach `__test`** współlokowanych obok kodu, który testują
  (np. `src/lib/__test/jwt.test.ts` testuje `src/lib/jwt.ts`, import `'../jwt'`). Nazewnictwo
  plików bez zmian (`*.test.ts`). Vitest auto-wykrywa testy, więc nie trzeba zmieniać konfiguracji.
- **Maile buduj WYŁĄCZNIE przez `buildLinkEmail`** (`backend/src/lib/emails/build-link-email.ts`).
  Trzyma wspólny, brandowany layout (kolory motywu, układ tabelowy) ORAZ obowiązkową **notę
  bezpieczeństwa antyphishing** (`SECURITY_NOTICE`) w każdym mailu. Nie twórz maili z pominięciem
  tego buildera. Nowy szablon → dopisz go do testu `emails/__test/security-notice.test.ts`.
- **Modale — JEDEN wspólny typ w całej aplikacji.** Każdy `Modal` (Mantine) używa wspólnego,
  brandowanego **zielonego nagłówka** `forestModalHeaderStyles` (`frontend/src/components/forestModalStyles.ts`)
  — leśny gradient, miodowy serifowy tytuł, kremowy krzyżyk (jak modal rezerwacji). Podłącz przez
  `styles={forestModalHeaderStyles}` (lub spread, gdy modal dokłada własne `content`/`body`:
  `styles={{ ...forestModalHeaderStyles, content: {…} }}`). Nie twórz modali z domyślnym/innym
  nagłówkiem. Dotyczy też modali w panelu i komponentów współdzielonych.
- **Tłumaczenia (i18n) — obowiązkowe dla każdego nowego modułu frontu.** Żadnych tekstów
  na sztywno w JSX. Używamy `i18next` + `react-i18next`. Tłumaczenia trzymamy centralnie
  w `src/core/locale/locale.ts` (jeden wspólny słownik), rejestrowany w `src/core/i18n/index.ts`.
  **Każdy moduł ma swój KLUCZ GŁÓWNY** na najwyższym poziomie słownika — cały tekst modułu
  siedzi pod nim (np. moduł Login → `login.*`: `login.signIn.title`, `login.fields.email.label`).
  Kolejne moduły dokładają własny klucz główny (`offers.*`…). Na razie tylko polski (bez
  przełącznika języków). Teksty z markupem (linki, `<em>`, `<br>`) → `<Trans>`; w stringach
  `<Trans>` nie używaj nazw znaczników będących pustymi elementami HTML (`link`, `br`, `img`…) —
  użyj własnych (`lnk`, `terms`).
- **React — oddzielaj widok od logiki przez hooki.** Komponent odpowiada za **widok** (JSX,
  prezentacja). Całą logikę/akcje (pobieranie danych, mutacje, stan, obsługa zdarzeń) wynoś do
  **custom hooka** (`useCosTam`). Komponent konsumuje hooka i renderuje — nie trzyma logiki w sobie.

  ```tsx
  // logika → hook
  const useOffers = () => {
    const [offers, setOffers] = useState<Offer[]>([]);
    const loadOffers = async () => { /* fetch do API */ };
    useEffect(() => { loadOffers(); }, []);
    return { offers, loadOffers };
  };

  // widok → komponent (tylko prezentacja)
  const OffersPage = () => {
    const { offers } = useOffers();
    return <OffersGrid items={offers} />;
  };
  ```
