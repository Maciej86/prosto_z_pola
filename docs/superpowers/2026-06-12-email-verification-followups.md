# Do zrobienia później — weryfikacja e-mail (świadomie poza zakresem)

Lista rzeczy odłożonych przy implementacji weryfikacji adresu e-mail (2026-06-12).
Funkcja działa end-to-end (rejestracja → mail w Mailpit → `POST /api/auth/verify`).
Poniższe punkty to **świadome odłożenia**, nie braki do naprawy.

Powiązane dokumenty:
- Spec: [`specs/2026-06-12-email-verification-design.md`](specs/2026-06-12-email-verification-design.md)
- Plan: [`plans/2026-06-12-email-verification.md`](plans/2026-06-12-email-verification.md)

## Funkcjonalne (do zrobienia przy budowie kolejnych części)

- [ ] **Blokada logowania dla niezweryfikowanych.** Trasy logowania jeszcze nie ma. Gdy powstanie,
  ma odrzucać konta z `email_verified_at IS NULL` kluczem `api.auth.emailNotVerified` i sugerować
  „wyślij link ponownie".

- [ ] **Strona frontu `/verify`.** UX: komunikat „Trwa weryfikacja…" → sukces/błąd →
  przy sukcesie automatyczny redirect na stronę logowania. **API jest gotowe**
  (`POST /api/auth/verify` z `{ token }`) — to tylko cienka warstwa React + hook.

- [ ] **Przycisk „wyślij link ponownie" na froncie** → `POST /api/auth/resend-verification`
  z `{ email }` (odpowiedź zawsze identyczna, bez zdradzania czy konto istnieje).

- [ ] **Klucze i18n dla frontu** (do dodania w słowniku, gdy front powstanie):
  `api.auth.verifySuccess`, `api.auth.verifyInvalid`, `api.auth.verifyExpired`,
  `api.auth.resendSuccess`, `api.auth.emailNotVerified`,
  `api.validation.token.required`, `api.validation.token.max`,
  oraz **zmieniona treść** `api.auth.registerSuccess` (ma informować o wysłanym mailu).

## Bezpieczeństwo (odnotowane przez przegląd kodu — do rozważenia kiedyś)

- [ ] **Otwarty CORS.** W `backend/src/server.ts` jest `app.use(cors())` bez ograniczenia origin —
  każda strona może wołać API. OK na lokalny dev, **do zacieśnienia przed produkcją**
  (whitelist origin frontu). To nie pochodzi z tej zmiany — istniało wcześniej.

- [ ] **Timing side-channel na `/resend-verification`.** Treść odpowiedzi jest zawsze taka sama
  (ochrona przed user enumeration), ale czas odpowiedzi się różni: gdy konto istnieje i jest
  niezweryfikowane, robimy zapis do bazy + wysyłkę SMTP (~100–500 ms); gdy nie istnieje — zwracamy
  od razu (~5 ms). Atakujący może po czasie odpowiedzi zgadywać, które e-maile są w bazie.
  Poza zakresem MVP; fix wymagałby np. sztucznego wyrównania czasu odpowiedzi.
