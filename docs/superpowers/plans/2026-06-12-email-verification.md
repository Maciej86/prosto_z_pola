# Weryfikacja adresu e-mail przy rejestracji — plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Przy rejestracji wysyłać e-mail z linkiem potwierdzającym adres; konto pozostaje niezweryfikowane do kliknięcia linku. Lokalnie maile łapie Mailpit, na produkcji wysyła Mailgun (zmiana tylko w `.env`).

**Architecture:** Express + mysql2 (surowy SQL, named placeholders), wzorzec koperty `ok`/`fail`. Token losowy (`crypto.randomBytes`) trafia do linku; w bazie trzymamy jego SHA-256. Osobna tabela `email_verification_tokens` (jednorazowość + wygaśnięcie). Wysyłka przez Nodemailer (transport z `.env`). Trzy zapytania (folder-per-query) + trzy trasy (`/register` modyfikacja, `/verify`, `/resend-verification`).

**Tech Stack:** Node + TypeScript (ESM, NodeNext), Express 4, mysql2, Nodemailer, Zod, Vitest (nowy, do testów czystych funkcji), Mailpit przez Docker.

---

## ⚠️ Zasady wykonania (WAŻNE — reguła projektu)

- **NIE wykonuj `git commit` ani `git push`.** Gdzie plan mówi „Punkt kontrolny", **zatrzymaj się i pokaż diff autorowi** — commituje ręcznie po review (patrz `CLAUDE.md`).
- **Funkcje strzałkowe** wszędzie. Surowy SQL z parametrami `:nazwa`. Komentarze i `message` po polsku (te ostatnie to KLUCZE i18n, nie gotowy tekst).
- Wszystkie ścieżki są względem katalogu repo `/home/maciej/www/ogrodnik`.

---

## Struktura plików

**Tworzone:**
- `backend/docker-compose.yml` — usługa Mailpit (SMTP 1030, web 8030).
- `backend/db/migrations/2026-06-12-email-verification.sql` — migracja addytywna dla istniejącej dev DB.
- `backend/vitest.config.ts` — konfiguracja Vitest.
- `backend/src/lib/tokens.ts` — generowanie surowego tokenu + SHA-256 (czysta funkcja).
- `backend/src/lib/tokens.test.ts` — testy `tokens.ts`.
- `backend/src/lib/emails/verify-email.ts` — budowa treści maila weryfikacyjnego (czysta funkcja).
- `backend/src/lib/emails/verify-email.test.ts` — testy szablonu.
- `backend/src/lib/mailer.ts` — transport Nodemailer + `sendMail`.
- `backend/src/query/issue_verification_token/issue_verification_token.ts` — unieważnij stare tokeny usera + wstaw nowy.
- `backend/src/query/verify_email_token/verify_email_token.ts` — sprawdź token, ustaw `email_verified_at`, oznacz token jako użyty.
- `backend/src/query/find_unverified_user/find_unverified_user.ts` — znajdź konto po e-mailu tylko gdy niezweryfikowane (pod „wyślij ponownie").

**Modyfikowane:**
- `backend/package.json` — zależności (`nodemailer`, `@types/nodemailer`, `vitest`) + skrypty `test`.
- `backend/tsconfig.json` — wyklucz pliki testów z `build`.
- `backend/.env` i `backend/.env.example` — zmienne SMTP/APP/TTL.
- `backend/src/config/env.ts` — sekcja `mail`, `app`, `emailVerifyTtlHours`.
- `backend/db/schema.sql` — nowa tabela, kolumna `users.email_verified_at`, rozszerzony ENUM `audit_log.action` (dla świeżych instalacji).
- `backend/src/lib/audit.ts` — nowe wartości typu `AuditAction`.
- `backend/src/config/schemas.ts` — `verifyEmailSchema`, `resendVerificationSchema`.
- `backend/src/routes/auth_api.ts` — `/register` (wysyłka maila), nowe `/verify` i `/resend-verification`.

---

## Task 1: Mailpit przez Docker

**Files:**
- Create: `backend/docker-compose.yml`

- [ ] **Step 1: Utwórz `backend/docker-compose.yml`**

```yaml
# Lokalne usługi deweloperskie. Mailpit = fałszywy serwer SMTP, który łapie maile
# i pokazuje je w przeglądarce — nic nie wychodzi w świat.
services:
  mailpit:
    image: axllent/mailpit:latest
    container_name: pzp_mailpit
    restart: unless-stopped
    ports:
      - "1030:1025"   # SMTP — tu backend zostawia maile (host:1030 -> kontener:1025)
      - "8030:8025"   # Web UI — panel ze skrzynką (http://localhost:8030)
```

- [ ] **Step 2: Uruchom i zweryfikuj**

Run: `cd backend && docker compose up -d`
Następnie otwórz w przeglądarce: `http://localhost:8030`
Expected: panel Mailpit ładuje się, skrzynka pusta. `docker compose ps` pokazuje `pzp_mailpit` jako `running`.

- [ ] **Step 3: Punkt kontrolny** — pokaż autorowi `docker-compose.yml` i potwierdź, że panel działa na 8030.

---

## Task 2: Zmienne środowiskowe

**Files:**
- Modify: `backend/.env.example`
- Modify: `backend/.env`
- Modify: `backend/src/config/env.ts`

- [ ] **Step 1: Dopisz do `backend/.env.example`** (na końcu pliku)

```
# --- Poczta (SMTP) ---
# Lokalnie: Mailpit (SMTP na 1030, panel na 8030). Prod: dane Mailguna.
SMTP_HOST=localhost
SMTP_PORT=1030
SMTP_USER=
SMTP_PASS=
SMTP_SECURE=false
MAIL_FROM=Prosto z Pola <no-reply@prostozpola.pl>

# Adres frontu — baza linku weryfikacyjnego (strona /verify)
APP_URL=http://localhost:5173
# Ważność linku weryfikacyjnego w godzinach
EMAIL_VERIFY_TTL_HOURS=24
```

- [ ] **Step 2: Dopisz te same klucze do `backend/.env`** (wartości lokalne — `SMTP_USER`/`SMTP_PASS` puste).

- [ ] **Step 3: Rozszerz `backend/src/config/env.ts`** — w obiekcie `env`, po polu `bcryptRounds`, dodaj:

```ts
  // Poczta wychodząca (SMTP). Lokalnie Mailpit, na prod Mailgun — zmienia się tylko .env.
  mail: {
    host: optional('SMTP_HOST', 'localhost'),
    port: Number(optional('SMTP_PORT', '1030')),
    // Puste = transport bez logowania (Mailpit). Na prod ustaw dane Mailguna.
    user: optional('SMTP_USER', ''),
    pass: optional('SMTP_PASS', ''),
    // TLS od pierwszego bajtu (zwykle port 465). Mailpit: false.
    secure: optional('SMTP_SECURE', 'false') === 'true',
    from: optional('MAIL_FROM', 'Prosto z Pola <no-reply@prostozpola.pl>'),
  },
  // Adres frontu — baza do budowy linku weryfikacyjnego.
  app: {
    url: optional('APP_URL', 'http://localhost:5173'),
  },
  // Ważność linku weryfikacyjnego (godziny).
  emailVerifyTtlHours: Number(optional('EMAIL_VERIFY_TTL_HOURS', '24')),
```

- [ ] **Step 4: Zweryfikuj, że backend startuje**

Run: `cd backend && npm run dev`
Expected: log „Backend ... wystartował"; brak błędu „Brak wymaganej zmiennej środowiskowej". Zatrzymaj (`Ctrl+C`).

- [ ] **Step 5: Punkt kontrolny** — pokaż diff `.env.example` i `env.ts`.

---

## Task 3: Baza danych — tabela, kolumna, ENUM audytu

Dev DB `prosto_z_pola_dev` ma już dane, więc migracja jest **addytywna** (`ALTER`/`CREATE`), a `schema.sql` aktualizujemy równolegle dla świeżych instalacji.

**Files:**
- Create: `backend/db/migrations/2026-06-12-email-verification.sql`
- Modify: `backend/db/schema.sql`

- [ ] **Step 1: Utwórz `backend/db/migrations/2026-06-12-email-verification.sql`**

```sql
-- Migracja: weryfikacja adresu e-mail przy rejestracji (addytywna, bez utraty danych).
SET NAMES utf8mb4;

-- 1) Stan weryfikacji adresu na koncie (NULL = niezweryfikowany).
--    UWAGA: to NIE jest istniejąca kolumna `verified` (tamta = zaufanie/reputacja).
ALTER TABLE users
  ADD COLUMN email_verified_at DATETIME NULL AFTER farm_name;

-- 2) Tabela tokenów weryfikacyjnych (jednorazowe, z wygaśnięciem).
CREATE TABLE email_verification_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64)        NOT NULL,   -- SHA-256 (hex) z surowego tokenu
  expires_at  DATETIME        NOT NULL,
  consumed_at DATETIME        NULL,        -- moment użycia (jednorazowość)
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_evt_token_hash (token_hash),
  KEY idx_evt_user (user_id),
  CONSTRAINT fk_evt_user FOREIGN KEY (user_id)
      REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3) Nowe akcje audytu.
ALTER TABLE audit_log
  MODIFY COLUMN action ENUM(
    'create','update','archive','restore','publish','hard_delete',
    'login','logout','register',
    'email_verify_sent','email_verified','email_verify_resent'
  ) NOT NULL;
```

- [ ] **Step 2: Zastosuj migrację na dev DB**

Run: `mysql -u root prosto_z_pola_dev < backend/db/migrations/2026-06-12-email-verification.sql`
(Jeśli `root` ma hasło: dodaj `-p`. Host inny niż localhost: `-h`.)

- [ ] **Step 3: Zweryfikuj zmiany w bazie**

Run:
```bash
mysql -u root prosto_z_pola_dev -e "SHOW COLUMNS FROM users LIKE 'email_verified_at'; SHOW TABLES LIKE 'email_verification_tokens'; SHOW COLUMNS FROM audit_log LIKE 'action';"
```
Expected: kolumna `email_verified_at` (typ `datetime`, `YES` null); tabela `email_verification_tokens` istnieje; ENUM `action` zawiera `email_verify_sent`, `email_verified`, `email_verify_resent`.

- [ ] **Step 4: Zaktualizuj `backend/db/schema.sql`** (dla świeżych instalacji):
  1. W tabeli `users` dodaj linię po `farm_name`:
     ```sql
     email_verified_at DATETIME NULL,                          -- email verification (NULL = unverified; NOT the `verified` trust flag)
     ```
  2. Rozszerz ENUM w `audit_log.action` o `'email_verify_sent','email_verified','email_verify_resent'`.
  3. Po bloku `refresh_tokens` (przed `audit_log`) dodaj definicję tabeli `email_verification_tokens` (jak w migracji powyżej, ten sam DDL).

- [ ] **Step 5: Punkt kontrolny** — pokaż migrację + diff `schema.sql`.

---

## Task 4: Zależności + Vitest

**Files:**
- Modify: `backend/package.json`
- Modify: `backend/tsconfig.json`
- Create: `backend/vitest.config.ts`

- [ ] **Step 1: Zainstaluj zależności**

Run:
```bash
cd backend && npm install nodemailer && npm install -D @types/nodemailer vitest
```
Expected: instalacja bez błędów; `package.json` ma `nodemailer` w `dependencies`, `@types/nodemailer` i `vitest` w `devDependencies`.

- [ ] **Step 2: Dodaj skrypty testów do `backend/package.json`** (w sekcji `scripts`)

```json
    "test": "vitest run",
    "test:watch": "vitest"
```

- [ ] **Step 3: Utwórz `backend/vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';

// Testujemy tylko czyste funkcje (bez bazy/SMTP) — pliki *.test.ts obok modułów.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
});
```

- [ ] **Step 4: Wyklucz testy z kompilacji w `backend/tsconfig.json`** — dodaj klucz `exclude` obok `include`:

```json
  "exclude": ["node_modules", "dist", "src/**/*.test.ts"]
```

- [ ] **Step 5: Zweryfikuj, że Vitest działa (na razie bez testów)**

Run: `cd backend && npm test`
Expected: Vitest startuje i kończy się komunikatem „No test files found" (to OK — testy dodamy w kolejnych zadaniach).

- [ ] **Step 6: Punkt kontrolny** — pokaż diff `package.json`, `tsconfig.json`, `vitest.config.ts`.

---

## Task 5: Generowanie i hashowanie tokenu (TDD)

**Files:**
- Create: `backend/src/lib/tokens.ts`
- Test: `backend/src/lib/tokens.test.ts`

- [ ] **Step 1: Napisz test (`backend/src/lib/tokens.test.ts`)**

```ts
import { describe, it, expect } from 'vitest';
import { createVerificationToken, hashToken } from './tokens';

describe('hashToken', () => {
  it('jest deterministyczny i zwraca 64 znaki hex (SHA-256)', () => {
    const a = hashToken('abc');
    const b = hashToken('abc');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('różne wejście → różny hash', () => {
    expect(hashToken('abc')).not.toBe(hashToken('abd'));
  });
});

describe('createVerificationToken', () => {
  it('zwraca surowy token (64 hex) oraz jego hash zgodny z hashToken', () => {
    const { raw, hash } = createVerificationToken();
    expect(raw).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashToken(raw));
  });

  it('kolejne wywołania dają różne tokeny', () => {
    expect(createVerificationToken().raw).not.toBe(createVerificationToken().raw);
  });
});
```

- [ ] **Step 2: Uruchom test — ma NIE przejść**

Run: `cd backend && npx vitest run src/lib/tokens.test.ts`
Expected: FAIL — „Failed to resolve import './tokens'" / „createVerificationToken is not a function".

- [ ] **Step 3: Zaimplementuj `backend/src/lib/tokens.ts`**

```ts
import { randomBytes, createHash } from 'node:crypto';

/** SHA-256 (hex) z surowego tokenu. W bazie trzymamy wyłącznie hash. */
export const hashToken = (raw: string): string =>
  createHash('sha256').update(raw).digest('hex');

/**
 * Generuje losowy token weryfikacyjny.
 * - `raw` (64 znaki hex) trafia TYLKO do linku w mailu,
 * - `hash` (SHA-256) zapisujemy w bazie.
 */
export const createVerificationToken = (): { raw: string; hash: string } => {
  const raw = randomBytes(32).toString('hex');
  return { raw, hash: hashToken(raw) };
};
```

- [ ] **Step 4: Uruchom test — ma przejść**

Run: `cd backend && npx vitest run src/lib/tokens.test.ts`
Expected: PASS (4 testy).

- [ ] **Step 5: Punkt kontrolny** — pokaż `tokens.ts` + wynik testów.

---

## Task 6: Treść maila weryfikacyjnego (TDD)

**Files:**
- Create: `backend/src/lib/emails/verify-email.ts`
- Test: `backend/src/lib/emails/verify-email.test.ts`

- [ ] **Step 1: Napisz test (`backend/src/lib/emails/verify-email.test.ts`)**

```ts
import { describe, it, expect } from 'vitest';
import { buildVerifyEmail } from './verify-email';

describe('buildVerifyEmail', () => {
  const mail = buildVerifyEmail({
    displayName: 'Janek',
    verifyUrl: 'http://localhost:5173/verify?token=abc123',
  });

  it('ma niepusty temat', () => {
    expect(mail.subject.length).toBeGreaterThan(0);
  });

  it('wersja HTML zawiera nick i link', () => {
    expect(mail.html).toContain('Janek');
    expect(mail.html).toContain('http://localhost:5173/verify?token=abc123');
  });

  it('wersja tekstowa zawiera link', () => {
    expect(mail.text).toContain('http://localhost:5173/verify?token=abc123');
  });
});
```

- [ ] **Step 2: Uruchom test — ma NIE przejść**

Run: `cd backend && npx vitest run src/lib/emails/verify-email.test.ts`
Expected: FAIL — „Failed to resolve import './verify-email'".

- [ ] **Step 3: Zaimplementuj `backend/src/lib/emails/verify-email.ts`**

```ts
export interface VerifyEmailParams {
  displayName: string;
  verifyUrl: string;
}

export interface BuiltEmail {
  subject: string;
  text: string;
  html: string;
}

/**
 * Buduje treść maila potwierdzającego adres (temat + wersja tekstowa + HTML).
 * Treść po polsku — to mail do użytkownika, nie klucz i18n.
 */
export const buildVerifyEmail = ({ displayName, verifyUrl }: VerifyEmailParams): BuiltEmail => {
  const subject = 'Potwierdź swój adres e-mail — Prosto z Pola';

  const text = [
    `Cześć ${displayName}!`,
    '',
    'Dziękujemy za rejestrację w Prosto z Pola.',
    'Potwierdź swój adres e-mail, otwierając poniższy link (ważny 24 godziny):',
    '',
    verifyUrl,
    '',
    'Jeśli to nie Ty zakładałeś konto, zignoruj tę wiadomość.',
  ].join('\n');

  const html = `
  <div style="font-family:system-ui,Arial,sans-serif;max-width:520px;margin:0 auto;color:#1f2937;">
    <h1 style="font-size:20px;">Cześć ${displayName}!</h1>
    <p>Dziękujemy za rejestrację w <strong>Prosto z Pola</strong>.</p>
    <p>Potwierdź swój adres e-mail, klikając przycisk poniżej (link ważny 24 godziny):</p>
    <p style="margin:24px 0;">
      <a href="${verifyUrl}"
         style="background:#3f6212;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;">
        Potwierdzam adres e-mail
      </a>
    </p>
    <p style="font-size:13px;color:#6b7280;">
      Jeśli przycisk nie działa, skopiuj ten link do przeglądarki:<br>
      <a href="${verifyUrl}">${verifyUrl}</a>
    </p>
    <p style="font-size:13px;color:#6b7280;">Jeśli to nie Ty zakładałeś konto, zignoruj tę wiadomość.</p>
  </div>`;

  return { subject, text, html };
};
```

- [ ] **Step 4: Uruchom test — ma przejść**

Run: `cd backend && npx vitest run src/lib/emails/verify-email.test.ts`
Expected: PASS (3 testy).

- [ ] **Step 5: Punkt kontrolny** — pokaż `verify-email.ts` + wynik testów.

---

## Task 7: Transport Nodemailer (`sendMail`)

Bez testu jednostkowego (wymaga SMTP) — weryfikacja integracyjna w Task 11 przez Mailpit.

**Files:**
- Create: `backend/src/lib/mailer.ts`

- [ ] **Step 1: Zaimplementuj `backend/src/lib/mailer.ts`**

```ts
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from './logger.js';

// Puste SMTP_USER → transport bez logowania (Mailpit lokalnie). Na prod: dane Mailguna.
const auth = env.mail.user ? { user: env.mail.user, pass: env.mail.pass } : undefined;

const transport = nodemailer.createTransport({
  host: env.mail.host,
  port: env.mail.port,
  secure: env.mail.secure,
  auth,
});

export interface SendMailParams {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Wysyła maila przez skonfigurowany transport. Rzuca błąd przy awarii SMTP. */
export const sendMail = async ({ to, subject, text, html }: SendMailParams): Promise<void> => {
  await transport.sendMail({ from: env.mail.from, to, subject, text, html });
  logger.info('Wysłano e-mail', { to, subject });
};
```

- [ ] **Step 2: Zweryfikuj, że backend nadal się kompiluje/startuje**

Run: `cd backend && npm run dev`
Expected: start bez błędów TS. Zatrzymaj (`Ctrl+C`).

- [ ] **Step 3: Punkt kontrolny** — pokaż `mailer.ts`.

---

## Task 8: Zapytanie — wystawienie tokenu (`issue_verification_token`)

Unieważnia poprzednie aktywne tokeny usera i wstawia nowy, w transakcji. Używane przez `/register` i `/resend-verification`.

**Files:**
- Create: `backend/src/query/issue_verification_token/issue_verification_token.ts`

- [ ] **Step 1: Zaimplementuj zapytanie**

```ts
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface IssueTokenInput {
  userId: number;
  tokenHash: string;
  ttlHours: number;
}

/**
 * Wystawia nowy token weryfikacyjny dla użytkownika:
 *  1) oznacza wszystkie jego dotąd nieużyte tokeny jako użyte (unieważnienie),
 *  2) wstawia nowy token z wygaśnięciem NOW() + ttlHours (liczone zegarem bazy).
 * Całość w transakcji — albo oba kroki, albo żaden.
 */
export const issue_verification_token = async (input: IssueTokenInput): Promise<void> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.execute<ResultSetHeader>(
      `UPDATE email_verification_tokens
          SET consumed_at = NOW()
        WHERE user_id = :userId AND consumed_at IS NULL`,
      { userId: input.userId },
    );

    await conn.execute<ResultSetHeader>(
      `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
       VALUES (:userId, :tokenHash, DATE_ADD(NOW(), INTERVAL :ttlHours HOUR))`,
      { userId: input.userId, tokenHash: input.tokenHash, ttlHours: input.ttlHours },
    );

    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
};
```

- [ ] **Step 2: Weryfikacja integracyjna (po Task 10, w Task 11).** Na tym etapie tylko sprawdź kompilację:

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów dotyczących tego pliku.

- [ ] **Step 3: Punkt kontrolny** — pokaż plik.

---

## Task 9: Zapytanie — weryfikacja tokenu (`verify_email_token`)

**Files:**
- Create: `backend/src/query/verify_email_token/verify_email_token.ts`

- [ ] **Step 1: Zaimplementuj zapytanie**

```ts
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { logger } from '../../lib/logger.js';

interface TokenRow extends RowDataPacket {
  id: number;
  user_id: number;
  email: string;
  consumed_at: string | null;
  is_expired: number; // 1 = wygasł (porównanie zegarem bazy)
}

export interface VerifiedData {
  userId: number;
  email: string;
}

/**
 * Weryfikuje token (po jego hashu):
 *  - brak / już użyty            → fail('api.auth.verifyInvalid'),
 *  - wygasł                      → fail('api.auth.verifyExpired'),
 *  - OK → ustawia users.email_verified_at = NOW(), token consumed_at = NOW()
 *         (transakcja) i zwraca ok('api.auth.verifySuccess', { userId, email }).
 */
export const verify_email_token = async (
  tokenHash: string,
): Promise<ApiEnvelope<VerifiedData | null>> => {
  try {
    const [rows] = await pool.execute<TokenRow[]>(
      `SELECT t.id, t.user_id, u.email, t.consumed_at,
              (t.expires_at < NOW()) AS is_expired
         FROM email_verification_tokens t
         JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = :tokenHash
        LIMIT 1`,
      { tokenHash },
    );

    const row = rows[0];
    if (!row || row.consumed_at !== null) return fail('api.auth.verifyInvalid');
    if (row.is_expired === 1) return fail('api.auth.verifyExpired');

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.execute<ResultSetHeader>(
        `UPDATE users SET email_verified_at = NOW() WHERE id = :userId`,
        { userId: row.user_id },
      );
      await conn.execute<ResultSetHeader>(
        `UPDATE email_verification_tokens SET consumed_at = NOW() WHERE id = :id`,
        { id: row.id },
      );
      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    return ok('api.auth.verifySuccess', { userId: row.user_id, email: row.email });
  } catch (error) {
    logger.error('Błąd zapytania verify_email_token', { error });
    return fail('api.server.error');
  }
};
```

- [ ] **Step 2: Sprawdź kompilację**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów dotyczących tego pliku.

- [ ] **Step 3: Punkt kontrolny** — pokaż plik.

---

## Task 10: Zapytanie — konto do ponownej wysyłki (`find_unverified_user`)

**Files:**
- Create: `backend/src/query/find_unverified_user/find_unverified_user.ts`

- [ ] **Step 1: Zaimplementuj zapytanie**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface UserRow extends RowDataPacket {
  id: number;
  email: string;
  displayName: string;
}

export interface UnverifiedUser {
  id: number;
  email: string;
  displayName: string;
}

/**
 * Zwraca konto po e-mailu TYLKO gdy istnieje i jest niezweryfikowane.
 * W innym wypadku null (konto nie istnieje LUB już zweryfikowane) — dzięki temu
 * trasa /resend-verification reaguje tak samo i nie zdradza, czy e-mail jest w bazie.
 */
export const find_unverified_user = async (email: string): Promise<UnverifiedUser | null> => {
  const [rows] = await pool.execute<UserRow[]>(
    `SELECT id, email, display_name AS displayName
       FROM users
      WHERE email = :email AND email_verified_at IS NULL
      LIMIT 1`,
    { email },
  );
  const row = rows[0];
  return row ? { id: row.id, email: row.email, displayName: row.displayName } : null;
};
```

- [ ] **Step 2: Sprawdź kompilację**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów dotyczących tego pliku.

- [ ] **Step 3: Punkt kontrolny** — pokaż plik.

---

## Task 11: Schematy walidacji (Zod)

**Files:**
- Modify: `backend/src/config/schemas.ts`

- [ ] **Step 1: Dopisz na końcu `backend/src/config/schemas.ts`**

```ts
/** Body trasy POST /api/auth/verify. `message` to KLUCZ i18n. */
export const verifyEmailSchema = z.object({
  token: z.string().min(1, 'api.validation.token.required'),
});
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

/** Body trasy POST /api/auth/resend-verification. */
export const resendVerificationSchema = z.object({
  email: z.email({ message: 'api.validation.email.invalid' }).max(255, 'api.validation.email.max'),
});
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;
```

- [ ] **Step 2: Sprawdź kompilację**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 3: Punkt kontrolny** — pokaż diff.

---

## Task 12: Rozszerzenie typu audytu

**Files:**
- Modify: `backend/src/lib/audit.ts`

- [ ] **Step 1: Rozszerz `AuditAction`** w `backend/src/lib/audit.ts` — dodaj trzy wartości na końcu unii (przed `;`):

```ts
  | 'register'
  | 'email_verify_sent'
  | 'email_verified'
  | 'email_verify_resent';
```

- [ ] **Step 2: Sprawdź kompilację**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 3: Punkt kontrolny** — pokaż diff.

---

## Task 13: Trasy auth — `/register` (wysyłka), `/verify`, `/resend-verification`

**Files:**
- Modify: `backend/src/routes/auth_api.ts`

- [ ] **Step 1: Zaktualizuj importy** na górze `backend/src/routes/auth_api.ts`:

```ts
import { Router } from 'express';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { registerSchema, verifyEmailSchema, resendVerificationSchema } from '../config/schemas.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { writeAudit } from '../lib/audit.js';
import { createVerificationToken, hashToken } from '../lib/tokens.js';
import { buildVerifyEmail } from '../lib/emails/verify-email.js';
import { sendMail } from '../lib/mailer.js';
import { create_user } from '../query/create_user/create_user.js';
import { issue_verification_token } from '../query/issue_verification_token/issue_verification_token.js';
import { verify_email_token } from '../query/verify_email_token/verify_email_token.js';
import { find_unverified_user } from '../query/find_unverified_user/find_unverified_user.js';
```

- [ ] **Step 2: Dodaj prywatny helper wysyłki** (po `const router = Router();`)

```ts
/**
 * Wystawia token i wysyła mail weryfikacyjny. Wydzielone, bo używają tego
 * zarówno /register, jak i /resend-verification. Błąd wysyłki NIE wywraca
 * operacji wywołującej — jest tu logowany i przerzucany dalej do obsługi w trasie.
 */
const sendVerificationEmail = async (user: { id: number; email: string; displayName: string }) => {
  const { raw, hash } = createVerificationToken();
  await issue_verification_token({ userId: user.id, tokenHash: hash, ttlHours: env.emailVerifyTtlHours });
  const verifyUrl = `${env.app.url}/verify?token=${raw}`;
  const mail = buildVerifyEmail({ displayName: user.displayName, verifyUrl });
  await sendMail({ to: user.email, subject: mail.subject, text: mail.text, html: mail.html });
};
```

- [ ] **Step 3: W trasie `/register`** — po udanym `create_user`, przed `res.send(envelope)`, dodaj wysyłkę maila. Zastąp obecne `res.send(envelope);` blokiem:

```ts
    // Konto powstało jako niezweryfikowane — wyślij link potwierdzający.
    // Błąd SMTP nie wywraca rejestracji: konto zostaje, user użyje "wyślij ponownie".
    if (!envelope.error && envelope.data) {
      const { id, email, displayName } = envelope.data.user;
      try {
        await sendVerificationEmail({ id, email, displayName });
        await writeAudit({
          userId: id,
          userEmail: email,
          action: 'email_verify_sent',
          entityType: 'user',
          entityId: id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
        });
      } catch (mailErr) {
        logger.error('Nie udało się wysłać maila weryfikacyjnego przy rejestracji', { err: mailErr, userId: id });
      }
    }

    res.send(envelope);
```

- [ ] **Step 4: Dodaj trasę `/verify`** (przed `export const authApi = router;`)

```ts
/**
 * POST /api/auth/verify — potwierdzenie adresu e-mail.
 * Body: { token }. Walidacja → hash → query verify_email_token → koperta.
 */
router.post('/verify', async (req, res) => {
  try {
    const result = verifyEmailSchema.safeParse(req.body);
    if (!result.success) {
      const fields = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return res.status(400).json(fail('api.validation.failed', { fields }));
    }

    const envelope = await verify_email_token(hashToken(result.data.token));

    if (!envelope.error && envelope.data) {
      try {
        await writeAudit({
          userId: envelope.data.userId,
          userEmail: envelope.data.email,
          action: 'email_verified',
          entityType: 'user',
          entityId: envelope.data.userId,
          ip: req.ip,
          userAgent: req.get('user-agent'),
        });
      } catch (auditErr) {
        logger.error('Nie udało się zapisać audytu weryfikacji', { err: auditErr });
      }
    }

    res.send(envelope);
  } catch (error) {
    logger.error('Błąd trasy /verify', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 5: Dodaj trasę `/resend-verification`** (przed `export const authApi = router;`)

```ts
/**
 * POST /api/auth/resend-verification — ponowna wysyłka linku.
 * Body: { email }. Odpowiedź ZAWSZE identyczna (ochrona przed user enumeration):
 * faktycznie wysyłamy mail tylko gdy konto istnieje i jest niezweryfikowane.
 */
router.post('/resend-verification', async (req, res) => {
  try {
    const result = resendVerificationSchema.safeParse(req.body);
    if (!result.success) {
      const fields = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return res.status(400).json(fail('api.validation.failed', { fields }));
    }

    const user = await find_unverified_user(result.data.email);
    if (user) {
      try {
        await sendVerificationEmail(user);
        await writeAudit({
          userId: user.id,
          userEmail: user.email,
          action: 'email_verify_resent',
          entityType: 'user',
          entityId: user.id,
          ip: req.ip,
          userAgent: req.get('user-agent'),
        });
      } catch (mailErr) {
        logger.error('Nie udało się ponownie wysłać maila weryfikacyjnego', { err: mailErr, userId: user.id });
      }
    }

    // Zawsze ten sam komunikat — nie zdradzamy, czy e-mail jest w bazie.
    res.send(ok('api.auth.resendSuccess'));
  } catch (error) {
    logger.error('Błąd trasy /resend-verification', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 6: Sprawdź kompilację i start**

Run: `cd backend && npx tsc --noEmit && npm run dev`
Expected: brak błędów TS; serwer startuje. Zatrzymaj po sprawdzeniu.

- [ ] **Step 7: Punkt kontrolny** — pokaż cały zmodyfikowany `auth_api.ts`.

---

## Task 14: Test end-to-end przez Mailpit

Wymaga: Mailpit (`docker compose up -d`), uruchomiony backend (`npm run dev`), zastosowana migracja (Task 3).

- [ ] **Step 1: Zarejestruj konto**

Run:
```bash
curl -s -X POST http://localhost:4000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"test@example.com","password":"haslo123!","displayName":"Janek","role":"customer"}'
```
Expected: koperta `{"message":"api.auth.registerSuccess","error":false,"data":{"user":{...}}}`.

- [ ] **Step 2: Sprawdź maila w Mailpit i pobierz token**

Otwórz `http://localhost:8030` — powinien być mail „Potwierdź swój adres e-mail". Skopiuj wartość `token` z linku `/verify?token=...`.
(Alternatywnie z API Mailpit: `curl -s http://localhost:8030/api/v1/messages` i odczytaj treść.)

- [ ] **Step 3: Potwierdź adres**

Run (podstaw skopiowany token):
```bash
curl -s -X POST http://localhost:4000/api/auth/verify \
  -H 'Content-Type: application/json' \
  -d '{"token":"WKLEJ_TOKEN"}'
```
Expected: `{"message":"api.auth.verifySuccess","error":false,"data":{"userId":...,"email":"test@example.com"}}`.

- [ ] **Step 4: Sprawdź bazę**

Run:
```bash
mysql -u root prosto_z_pola_dev -e "SELECT email, email_verified_at FROM users WHERE email='test@example.com'; SELECT action FROM audit_log WHERE entity_type='user' ORDER BY id DESC LIMIT 3;"
```
Expected: `email_verified_at` ustawione (nie NULL); w audycie m.in. `email_verified` i `email_verify_sent`.

- [ ] **Step 5: Token jednorazowy — ponowne użycie odrzucone**

Run: powtórz `curl` z Step 3 (ten sam token).
Expected: `{"message":"api.auth.verifyInvalid","error":true,...}`.

- [ ] **Step 6: „Wyślij ponownie" dla nieistniejącego konta — ten sam komunikat**

Run:
```bash
curl -s -X POST http://localhost:4000/api/auth/resend-verification \
  -H 'Content-Type: application/json' \
  -d '{"email":"nie-ma-takiego@example.com"}'
```
Expected: `{"message":"api.auth.resendSuccess","error":false,"data":null}` (i BRAK nowego maila w Mailpit).

- [ ] **Step 7: „Wyślij ponownie" dla istniejącego, niezweryfikowanego konta**

Zarejestruj drugie konto (np. `test2@example.com`), nie weryfikuj, potem:
```bash
curl -s -X POST http://localhost:4000/api/auth/resend-verification \
  -H 'Content-Type: application/json' \
  -d '{"email":"test2@example.com"}'
```
Expected: `api.auth.resendSuccess` ORAZ nowy mail w Mailpit. Stary token tego konta przestaje działać (Step 3 ze starym tokenem → `verifyInvalid`).

- [ ] **Step 8: Uruchom pełny zestaw testów jednostkowych**

Run: `cd backend && npm test`
Expected: PASS (testy `tokens` i `verify-email`).

- [ ] **Step 9: Punkt kontrolny końcowy** — podsumuj autorowi: co działa, wyniki testów, ewentualne uwagi. Autor robi review i commituje ręcznie.

---

## Uwagi końcowe / poza zakresem

- **Logowanie:** trasy logowania jeszcze nie ma. Gdy powstanie, MUSI odrzucać konta z `email_verified_at IS NULL` błędem `api.auth.emailNotVerified` i sugerować „wyślij ponownie". (Klucz już zaplanowany.)
- **Strona frontu `/verify`** (UX: komunikat → sukces/błąd → redirect na logowanie) — przy budowie frontu; API jest gotowe (`POST /api/auth/verify`).
- **Czyszczenie wygasłych tokenów** (node-cron) — pominięte; wygasłe i tak nie przechodzą walidacji.
- **i18n frontu:** klucze `api.auth.verifySuccess`, `api.auth.verifyInvalid`, `api.auth.verifyExpired`, `api.auth.resendSuccess`, `api.auth.emailNotVerified`, `api.validation.token.required` oraz zmieniona treść `api.auth.registerSuccess` — do dodania w słowniku frontu, gdy front powstanie.
```
