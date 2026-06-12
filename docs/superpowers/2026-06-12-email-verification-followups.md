# Do zrobienia później — weryfikacja e-mail (świadomie poza zakresem)

Lista rzeczy odłożonych przy implementacji weryfikacji adresu e-mail (2026-06-12).
Funkcja działa end-to-end (rejestracja → mail w Mailpit → `POST /api/auth/verify`).
Poniższe punkty to **świadome odłożenia**, nie braki do naprawy.

Powiązane dokumenty:
- Spec: [`specs/2026-06-12-email-verification-design.md`](specs/2026-06-12-email-verification-design.md)
- Plan: [`plans/2026-06-12-email-verification.md`](plans/2026-06-12-email-verification.md)

## Funkcjonalne (do zrobienia przy budowie kolejnych części)

- [x] **Blokada logowania dla niezweryfikowanych.** Zrobione (2026-06-12) — `POST /api/auth/login`
  odrzuca konta z `email_verified_at IS NULL` kluczem `api.auth.emailNotVerified`; front kieruje
  wtedy na `/verify` z prefillem e‑maila („wyślij link ponownie"). Spec:
  [`specs/2026-06-12-login-jwt-design.md`](specs/2026-06-12-login-jwt-design.md).

- [x] **Strona frontu `/verify`.** Zrobione (2026-06-12) — `pages/Verify` + hook `useVerifyEmail`:
  „Trwa weryfikacja…" → sukces (auto‑redirect na logowanie) / błąd → formularz „wyślij ponownie".

- [x] **Przycisk „wyślij link ponownie" na froncie** → zrobione; formularz na `/verify`
  woła `POST /api/auth/resend-verification` (odpowiedź zawsze identyczna).

- [x] **Klucze i18n dla frontu** — dodane w `locale.ts` (moduł `verify.*`, klucze `api.auth.*`,
  `api.validation.token.*`, `password.required`), w tym zmieniona treść `api.auth.registerSuccess`.

## Bezpieczeństwo (odnotowane przez przegląd kodu — do rozważenia kiedyś)

- [x] **Otwarty CORS.** Zrobione (2026-06-12) — `server.ts` używa
  `cors({ origin: env.corsOrigins, credentials: true })` z whitelistą z `CORS_ORIGINS`
  (domyślnie `APP_URL`). `credentials: true` jest wymagane dla ciasteczka refresh.

- [ ] **Timing side-channel na `/resend-verification`.** Treść odpowiedzi jest zawsze taka sama
  (ochrona przed user enumeration), ale czas odpowiedzi się różni: gdy konto istnieje i jest
  niezweryfikowane, robimy zapis do bazy + wysyłkę SMTP (~100–500 ms); gdy nie istnieje — zwracamy
  od razu (~5 ms). Atakujący może po czasie odpowiedzi zgadywać, które e-maile są w bazie.
  Poza zakresem MVP; fix wymagałby np. sztucznego wyrównania czasu odpowiedzi.
  (Uwaga: `POST /api/auth/login` dostał już ochronę czasową — zawsze wykonuje `bcrypt.compare`
  na stałym fałszywym hashu, gdy konta nie ma, więc tam timingu nie ma. `/resend` wciąż otwarte.)
