# Ustawienia konta — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Zasada repo (CLAUDE.md): Claude/worker NIE commituje.** Kroki „Checkpoint" = miejsce, gdzie AUTOR przegląda i commituje ręcznie. Worker NIE uruchamia `git commit`/`git push`. Kroki weryfikacji wymagające DZIAŁAJĄCEGO serwera/przeglądarki (curl do :4000, test w UI) to kroki AUTORA — worker je pomija i odnotowuje.

**Goal:** Zakładka Ustawienia panelu rolnika: edycja profilu (nick, nazwa gospodarstwa, zdjęcie profilowe, opis „O gospodarstwie"), zmiana hasła (z wylogowaniem innych sesji) i nieodwracalne usunięcie konta (hasło → kaskada + kasowanie plików + anonimizacja audytu).

**Architecture:** Nowy router `account_api.ts` (`requireAuth`) montowany pod `/api/account` z warstwą `query/users/*`. Awatar uploadowany „od razu" osobnym endpointem (multer+sharp, kwadrat) jak zdjęcia ofert; profil zbiera URL i zapisuje go przy `PATCH`. Front: strona z trzema sekcjami (Profil / Hasło / Usuń konto), logika w hookach. Reużycie istniejących helperów auth (`password`, `display-name`, `jwt`, `auth-cookie`, `user`, `audit`) i zapytań sesji (`issue_refresh_token`, `revoke_all_user_sessions`).

**Tech Stack:** Express + mysql2 + multer + sharp + zod (backend); React + Mantine + @mantine/dropzone + Tiptap (front).

**Spec:** `docs/superpowers/specs/2026-06-14-ustawienia-konta-design.md`

---

## File Structure

**Backend — tworzone:**
- `backend/src/routes/account_api.ts` — trasy `GET /account`, `PATCH /account/profile`, `PATCH /account/password`, `DELETE /account`.
- `backend/src/query/users/get_account.ts` — pola profilu zalogowanego usera.
- `backend/src/query/users/update_profile.ts` — walidacja unikalności nicku + UPDATE, zwrot usera.
- `backend/src/query/users/get_user_auth.ts` — `password_hash` (+ email) do weryfikacji i audytu.
- `backend/src/query/users/update_password.ts` — UPDATE hasła.
- `backend/src/query/users/delete_account.ts` — anonimizacja audytu + DELETE usera.
- `backend/src/query/users/__test/update_profile.test.ts`, `backend/src/lib/__test/avatar-image.test.ts`, `backend/src/config/__test/account-schemas.test.ts`

**Backend — modyfikowane:**
- `backend/db/schema.sql` — kolumny `users.avatar_url`, `users.bio`; enum `audit_log.action` += `password_change`, `account_delete`.
- `backend/src/lib/offer-image.ts` — `processAvatar` (kwadrat).
- `backend/src/routes/uploads_api.ts` — `POST /api/uploads/avatar`.
- `backend/src/config/schemas.ts` — `updateProfileSchema`, `changePasswordSchema`, `deleteAccountSchema`.
- `backend/src/lib/user.ts` — `PublicUser` += `avatarUrl`; mapper uwzględnia kolumnę.
- `backend/src/server.ts` — montaż `accountApi` pod `/api/account`.
- `backend/src/jobs/cleanup_orphan_photos.ts` — uwzględnić `users.avatar_url`.
- (sesja) query/mapy zwracające `PublicUser` z `/login` i `/refresh` muszą dołączyć `avatar_url` — sprawdzić `query/auth/*` i dostosować SELECT.

**Frontend — tworzone:**
- `frontend/src/api/account.ts` — `getAccount`, `updateProfile`, `changePassword`, `deleteAccount`.
- `frontend/src/components/AvatarUploader.tsx` + `frontend/src/components/useAvatarUploader.ts`.
- `frontend/src/pages/Account/settings/SettingsPage.tsx` (przebudowa placeholdera) + sekcje:
  `ProfileSection.tsx`, `PasswordSection.tsx`, `DangerZoneSection.tsx`.
- `frontend/src/pages/Account/settings/useAccountSettings.ts`, `usePasswordChange.ts`, `useDeleteAccount.ts`.

**Frontend — modyfikowane:**
- `frontend/src/api/uploads.ts` — `uploadAvatar`.
- `frontend/src/api/auth.ts` — `PublicUser` += `avatarUrl`.
- `frontend/src/core/auth/AuthContext.tsx` + `auth.ts` — `setUser`, podmiana access po zmianie hasła.
- `frontend/src/pages/Account/AccountProfileHeader.tsx` — awatar.
- `frontend/src/core/locale/locale.ts` — `account.settings.*`, `api.account.*`, `api.upload.avatar*`.

---

## Task B0: Schemat bazy — kolumny i enum audytu

**Files:** Modify `backend/db/schema.sql` + dev DB.

- [ ] **Step 1: Dodaj kolumny do `users`**

W `CREATE TABLE users`, po linii `farm_name ... NULL, -- farmers only`, dodaj:
```sql
  avatar_url      VARCHAR(255)    NULL,                         -- zdjęcie profilowe (/upload/<id>/avatar-<uuid>.webp)
  bio             TEXT            NULL,                         -- opis „O gospodarstwie" (sanityzowany HTML)
```

- [ ] **Step 2: Rozszerz enum `audit_log.action`**

W definicji kolumny `action ENUM(...)` dopisz wartości `'password_change','account_delete'` (po `'password_reset'`).

- [ ] **Step 3: Zastosuj na dev DB**

```bash
cd /home/maciej/www/ogrodnik/backend
mysql -uroot -p"$(grep -E '^MYSQL_PASSWORD=' .env | cut -d= -f2-)" prosto_z_pola_dev <<'SQL'
ALTER TABLE users
  ADD COLUMN avatar_url VARCHAR(255) NULL AFTER farm_name,
  ADD COLUMN bio TEXT NULL AFTER avatar_url;
ALTER TABLE audit_log
  MODIFY COLUMN action ENUM('create','update','archive','restore','publish','hard_delete','login','logout','register','email_verify_sent','email_verified','email_verify_resent','password_reset_requested','password_reset','password_change','account_delete') NOT NULL;
SQL
mysql -uroot -p"$(grep -E '^MYSQL_PASSWORD=' .env | cut -d= -f2-)" prosto_z_pola_dev -e "DESCRIBE users; SHOW COLUMNS FROM audit_log LIKE 'action';"
```
Expected: `avatar_url`, `bio` widoczne w `users`; enum zawiera nowe wartości. (Jeśli baza niedostępna — odnotuj jako krok autora; reszta planu nie wymaga tych kolumn do `tsc`.)

- [ ] **Step 4: Checkpoint — autor commituje (schema.sql).**

---

## Task B1: `processAvatar` (kwadrat) — TDD

**Files:** Modify `backend/src/lib/offer-image.ts`; Create `backend/src/lib/__test/avatar-image.test.ts`.

- [ ] **Step 1: Napisz test**

Create `backend/src/lib/__test/avatar-image.test.ts`:
```ts
import { describe, it, expect, afterAll } from 'vitest';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import sharp from 'sharp';
import { processAvatar } from '../offer-image';
import { env } from '../../config/env';

describe('processAvatar', () => {
  const userId = 999997;
  afterAll(async () => {
    await fs.rm(path.join(env.uploadDir, String(userId)), { recursive: true, force: true });
  });

  it('tworzy kwadratowy awatar (≤512) + miniaturę (≤128) i zwraca URL', async () => {
    // prostokąt 1200x800 → kwadrat (cover)
    const buf = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#7da890' } })
      .jpeg()
      .toBuffer();
    const { url } = await processAvatar(buf, userId);
    expect(url).toMatch(new RegExp(`^/upload/${userId}/avatar-[0-9a-f-]+\\.webp$`));

    const full = path.join(env.uploadDir, url.replace('/upload/', ''));
    const thumb = full.replace(/\.webp$/, '_thumb.webp');
    const fm = await sharp(full).metadata();
    const tm = await sharp(thumb).metadata();
    expect(fm.format).toBe('webp');
    expect(fm.width).toBe(512);
    expect(fm.height).toBe(512);
    expect(tm.width).toBe(128);
    expect(tm.height).toBe(128);
  });

  it('odrzuca dane niebędące obrazem', async () => {
    await expect(processAvatar(Buffer.from('nope'), userId)).rejects.toBeTruthy();
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/lib/__test/avatar-image.test.ts`
Expected: FAIL (brak `processAvatar`).

- [ ] **Step 3: Implementacja**

W `backend/src/lib/offer-image.ts` dodaj (po `processOfferPhoto`), reużywając istniejącej stałej `MAX_INPUT_PIXELS`:
```ts
const AVATAR_FULL = 512;
const AVATAR_THUMB = 128;

/**
 * Przetwarza zdjęcie profilowe: prostuje wg EXIF, KADRUJE DO KWADRATU (cover, środek),
 * pełny ≤512 px + miniatura ≤128 px, WebP q80 (strip metadanych). Zapis do upload/<userId>/.
 * Zwraca względny URL pełnego awatara (prefiks `avatar-`). Rzuca, jeśli wejście nie jest obrazem.
 */
export const processAvatar = async (
  buffer: Buffer,
  userId: number,
): Promise<{ url: string }> => {
  const id = randomUUID();
  const dir = path.join(env.uploadDir, String(userId));
  await fs.mkdir(dir, { recursive: true });

  const fullBuffer = await sharp(buffer, { failOn: 'error', limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize(AVATAR_FULL, AVATAR_FULL, { fit: 'cover', position: 'centre' })
    .webp({ quality: 80 })
    .toBuffer();
  await Promise.all([
    fs.writeFile(path.join(dir, `avatar-${id}.webp`), fullBuffer),
    sharp(fullBuffer)
      .resize(AVATAR_THUMB, AVATAR_THUMB, { fit: 'cover', position: 'centre' })
      .webp({ quality: 80 })
      .toFile(path.join(dir, `avatar-${id}_thumb.webp`)),
  ]);

  return { url: `/upload/${userId}/avatar-${id}.webp` };
};
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/lib/__test/avatar-image.test.ts`
Expected: PASS (2 testy).

- [ ] **Step 5: Checkpoint — autor commituje.**

---

## Task B2: Endpoint uploadu awatara

**Files:** Modify `backend/src/routes/uploads_api.ts`.

- [ ] **Step 1: Dodaj trasę `POST /avatar`**

W `uploads_api.ts` zaimportuj `processAvatar` (obok `processOfferPhoto`) i dodaj trasę analogiczną do `/offer-photo`, ale pole `avatar` i wywołanie `processAvatar`:
```ts
/** POST /api/uploads/avatar — pole `avatar`. Zwraca { url } przetworzonego (kwadrat) awatara. */
uploadsApi.post('/avatar', upload.single('avatar'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json(fail('api.upload.unsupportedType'));
    const result = await processAvatar(req.file.buffer, req.user!.id);
    res.status(201).json(ok('api.upload.success', result));
  } catch (error) {
    logger.error('Błąd /uploads/avatar', { error });
    res.status(400).json(fail('api.upload.failed'));
  }
});
```
(Reużywa istniejącego `upload` multera i error-handlera z tego pliku. Sprawdź, że `processAvatar` jest zaimportowane z `../lib/offer-image.js`.)

- [ ] **Step 2: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 3: Checkpoint — autor commituje (B1–B2).**

---

## Task B3: Schematy zod (profil / hasło / usunięcie) — TDD

**Files:** Modify `backend/src/config/schemas.ts`; Create `backend/src/config/__test/account-schemas.test.ts`.

- [ ] **Step 1: Napisz testy**

Create `backend/src/config/__test/account-schemas.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { updateProfileSchema, changePasswordSchema, deleteAccountSchema } from '../schemas';

describe('updateProfileSchema', () => {
  const base = { displayName: 'Rolnik', farmName: 'Pole', bio: null, avatarUrl: null };
  it('akceptuje poprawny profil', () => {
    expect(updateProfileSchema.safeParse(base).success).toBe(true);
  });
  it('akceptuje poprawny URL awatara', () => {
    expect(updateProfileSchema.safeParse({ ...base, avatarUrl: '/upload/5/avatar-abc.webp' }).success).toBe(true);
  });
  it('odrzuca obcy/niepoprawny URL awatara', () => {
    expect(updateProfileSchema.safeParse({ ...base, avatarUrl: 'http://evil/x.webp' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ ...base, avatarUrl: '/upload/5/abc.webp' }).success).toBe(false); // brak prefiksu avatar-
  });
  it('odrzuca za krótki nick', () => {
    expect(updateProfileSchema.safeParse({ ...base, displayName: 'a' }).success).toBe(false);
  });
});

describe('changePasswordSchema', () => {
  it('wymaga bieżącego i poprawnego nowego hasła', () => {
    expect(changePasswordSchema.safeParse({ currentPassword: 'x', newPassword: 'Haslo123!' }).success).toBe(true);
    expect(changePasswordSchema.safeParse({ currentPassword: '', newPassword: 'Haslo123!' }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ currentPassword: 'x', newPassword: 'slabe' }).success).toBe(false);
  });
});

describe('deleteAccountSchema', () => {
  it('wymaga bieżącego hasła', () => {
    expect(deleteAccountSchema.safeParse({ currentPassword: 'x' }).success).toBe(true);
    expect(deleteAccountSchema.safeParse({ currentPassword: '' }).success).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/config/__test/account-schemas.test.ts`
Expected: FAIL (brak schematów).

- [ ] **Step 3: Implementacja**

W `backend/src/config/schemas.ts` dodaj (reużywając istniejących stałych `PASSWORD_MIN`, `PASSWORD_HAS_DIGIT`, `PASSWORD_HAS_SPECIAL` i wzorca `displayName`/`farmName` z `registerSchema` — SPRAWDŹ ich realne nazwy w pliku i użyj tych samych reguł):
```ts
export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2, 'api.validation.displayName.min').max(80, 'api.validation.displayName.max'),
  farmName: z.string().trim().max(160, 'api.validation.farmName.max').nullable().optional(),
  bio: z.string().max(20000, 'api.validation.offer.descriptionMax').nullable().optional(),
  avatarUrl: z
    .string()
    .regex(/^\/upload\/\d+\/avatar-[0-9a-f-]+\.webp$/, 'api.account.photoInvalid')
    .nullable()
    .optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'api.validation.password.required'),
  newPassword: z
    .string()
    .min(PASSWORD_MIN, 'api.validation.password.min')
    .max(72, 'api.validation.password.max')
    .regex(PASSWORD_HAS_DIGIT, 'api.validation.password.digit')
    .regex(PASSWORD_HAS_SPECIAL, 'api.validation.password.special'),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const deleteAccountSchema = z.object({
  currentPassword: z.string().min(1, 'api.validation.password.required'),
});
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
```

- [ ] **Step 4: Uruchom — PASS + tsc**

Run: `cd backend && npx vitest run src/config/__test/account-schemas.test.ts && npx tsc --noEmit`
Expected: PASS; tsc bez błędów.

---

## Task B4: `PublicUser` + sesja z `avatarUrl`

**Files:** Modify `backend/src/lib/user.ts`; sprawdzić `query/auth/*` (SELECT do PublicUser).

- [ ] **Step 1: Dodaj `avatarUrl` do `PublicUser`**

W `backend/src/lib/user.ts`:
- do interfejsu `PublicUser` dodaj `avatarUrl: string | null;`
- w funkcji mapującej wiersz DB → `PublicUser` (sprawdź realną nazwę, np. `toPublicUser`) dodaj `avatarUrl: row.avatar_url ?? null,`.

- [ ] **Step 2: Dołóż `avatar_url` do SELECT-ów logowania/odświeżania**

Znajdź zapytania budujące `PublicUser` przy `/login` i `/refresh` (`query/auth/find_user_for_login.ts`, `query/auth/rotate_refresh_token.ts` lub pomocnik) i dodaj `avatar_url` do listy kolumn `SELECT`. (Bez tego `avatarUrl` byłby zawsze null po zalogowaniu.)

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task B5: Warstwa zapytań `query/users/*`

**Files:** Create `get_account.ts`, `get_user_auth.ts`, `update_profile.ts`, `update_password.ts`, `delete_account.ts` w `backend/src/query/users/`; Test `__test/update_profile.test.ts`.

- [ ] **Step 1: `get_account.ts`**

Create `backend/src/query/users/get_account.ts`:
```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface AccountData {
  email: string;
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  bio: string | null;
}
interface Row extends RowDataPacket {
  email: string;
  display_name: string;
  farm_name: string | null;
  avatar_url: string | null;
  bio: string | null;
}

/** Dane profilu zalogowanego usera do formularza ustawień. */
export const get_account = async (userId: number): Promise<AccountData | null> => {
  const [rows] = await pool.execute<Row[]>(
    `SELECT email, display_name, farm_name, avatar_url, bio FROM users WHERE id = :userId LIMIT 1`,
    { userId },
  );
  const r = rows[0];
  if (!r) return null;
  return { email: r.email, displayName: r.display_name, farmName: r.farm_name, avatarUrl: r.avatar_url, bio: r.bio };
};
```

- [ ] **Step 2: `get_user_auth.ts`** (hash + email do weryfikacji/audytu)

Create `backend/src/query/users/get_user_auth.ts`:
```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface Row extends RowDataPacket {
  password_hash: string;
  email: string;
}

/** password_hash + email zalogowanego usera (weryfikacja bieżącego hasła, audyt). */
export const get_user_auth = async (userId: number): Promise<{ passwordHash: string; email: string } | null> => {
  const [rows] = await pool.execute<Row[]>(
    `SELECT password_hash, email FROM users WHERE id = :userId LIMIT 1`,
    { userId },
  );
  const r = rows[0];
  return r ? { passwordHash: r.password_hash, email: r.email } : null;
};
```

- [ ] **Step 3: `update_password.ts`**

Create `backend/src/query/users/update_password.ts`:
```ts
import { pool } from '../../db/pool.js';

/** Ustawia nowy hash hasła. */
export const update_password = async (userId: number, passwordHash: string): Promise<void> => {
  await pool.execute(`UPDATE users SET password_hash = :passwordHash WHERE id = :userId`, {
    userId,
    passwordHash,
  });
};
```

- [ ] **Step 4: `delete_account.ts`** (anonimizacja audytu + DELETE)

Create `backend/src/query/users/delete_account.ts`:
```ts
import { pool } from '../../db/pool.js';

/**
 * Anonimizuje e-mail w audycie (RODO — audit przeżywa usunięcie), po czym kasuje usera.
 * Kaskada FK usuwa oferty/zdjęcia/rezerwacje/opinie/tokeny; audit_log.user_id → NULL.
 * Kasowanie plików z dysku robi trasa (poza transakcją bazy).
 */
export const delete_account = async (userId: number): Promise<void> => {
  await pool.execute(
    `UPDATE audit_log SET user_email = :anon WHERE user_id = :userId`,
    { anon: `deleted-${userId}@anon.local`, userId },
  );
  await pool.execute(`DELETE FROM users WHERE id = :userId`, { userId });
};
```

- [ ] **Step 5: Test `update_profile` (unikalność nicku) — napisz**

Create `backend/src/query/users/__test/update_profile.test.ts` — test integracyjny wymaga bazy; jeśli zespół testuje query mockiem, dostosuj. MINIMALNIE przetestuj normalizację/decyzję kolizji jako funkcję czystą, jeśli wydzielona. Jeśli `update_profile` korzysta z `normalizeDisplayName` + zapytania kolizji, dodaj test logiki kolizji (mock `pool`):
```ts
import { describe, it, expect, vi } from 'vitest';

// Mokujemy pool, by sprawdzić, że kolizja z CUDZYM userem daje błąd, a własny nick przechodzi.
vi.mock('../../../db/pool.js', () => ({ pool: { execute: vi.fn() } }));
import { pool } from '../../../db/pool.js';
import { update_profile } from '../update_profile';

const mockExec = pool.execute as unknown as ReturnType<typeof vi.fn>;

describe('update_profile — unikalność nicku', () => {
  it('odrzuca, gdy znormalizowany nick należy do innego usera', async () => {
    mockExec.mockResolvedValueOnce([[{ id: 42 }]]); // kolizja: inny user ma ten nick
    const res = await update_profile(1, { displayName: 'Zajęty', farmName: null, bio: null, avatarUrl: null });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.messageKey).toBe('api.account.displayNameTaken');
  });
});
```
(Dostosuj kształt mocka do realnej sekwencji zapytań w implementacji z kroku 6.)

- [ ] **Step 6: `update_profile.ts` — implementacja**

Create `backend/src/query/users/update_profile.ts`:
```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { normalizeDisplayName } from '../../lib/display-name.js';
import { sanitizeDescription } from '../../lib/sanitize-description.js';
import { get_account, type AccountData } from './get_account.js';

interface IdRow extends RowDataPacket { id: number }

export interface UpdateProfileFields {
  displayName: string;
  farmName: string | null;
  bio: string | null;
  avatarUrl: string | null;
}

/**
 * Aktualizuje profil. Nick unikalny po `display_name_normalized` (kolizja z CUDZYM userem →
 * błąd). Bio sanityzowane. Zwraca świeże dane konta albo błąd z kluczem i18n.
 */
export const update_profile = async (
  userId: number,
  input: UpdateProfileFields,
): Promise<{ ok: true; data: AccountData } | { ok: false; messageKey: string }> => {
  const normalized = normalizeDisplayName(input.displayName);

  const [clash] = await pool.execute<IdRow[]>(
    `SELECT id FROM users WHERE display_name_normalized = :normalized AND id <> :userId LIMIT 1`,
    { normalized, userId },
  );
  if (clash[0]) return { ok: false, messageKey: 'api.account.displayNameTaken' };

  const bio = input.bio ? sanitizeDescription(input.bio) || null : null;

  await pool.execute(
    `UPDATE users SET display_name = :displayName, display_name_normalized = :normalized,
        farm_name = :farmName, avatar_url = :avatarUrl, bio = :bio
      WHERE id = :userId`,
    {
      userId,
      displayName: input.displayName,
      normalized,
      farmName: input.farmName ?? null,
      avatarUrl: input.avatarUrl ?? null,
      bio,
    },
  );
  const data = await get_account(userId);
  return data ? { ok: true, data } : { ok: false, messageKey: 'api.server.error' };
};
```
(SPRAWDŹ realny eksport `normalizeDisplayName` w `lib/display-name.ts` i `sanitizeDescription` w `lib/sanitize-description.ts` — dostosuj importy.)

- [ ] **Step 7: Uruchom testy + tsc**

Run: `cd backend && npx vitest run src/query/users/__test/update_profile.test.ts && npx tsc --noEmit`
Expected: PASS; tsc bez błędów.

---

## Task B6: Router `account_api.ts` + montaż

**Files:** Create `backend/src/routes/account_api.ts`; Modify `backend/src/server.ts`.

- [ ] **Step 1: Router**

Create `backend/src/routes/account_api.ts`:
```ts
import { Router } from 'express';
import { requireAuth } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { env } from '../config/env.js';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { updateProfileSchema, changePasswordSchema, deleteAccountSchema } from '../config/schemas.js';
import { validationFields } from '../lib/validation.js';
import { get_account } from '../query/users/get_account.js';
import { get_user_auth } from '../query/users/get_user_auth.js';
import { update_profile } from '../query/users/update_profile.js';
import { update_password } from '../query/users/update_password.js';
import { delete_account } from '../query/users/delete_account.js';
import { isOwnedPhotoUrl, deletePhotoFiles } from '../lib/offer-image.js';
import { writeAudit } from '../lib/audit.js';
// Auth/sesja — REUŻYCIE istniejących helperów (SPRAWDŹ realne sygnatury i dostosuj):
import { verifyPassword, hashPassword } from '../lib/password.js';
import { signAccessToken } from '../lib/jwt.js';
import { setRefreshCookie, clearRefreshCookie, REFRESH_COOKIE } from '../lib/auth-cookie.js';
import { issue_refresh_token } from '../query/auth/issue_refresh_token.js';
import { revoke_all_user_sessions } from '../query/auth/revoke_all_user_sessions.js';

export const accountApi = Router();
accountApi.use(requireAuth);

/** GET /api/account — dane profilu do formularza. */
accountApi.get('/', async (req, res) => {
  try {
    const data = await get_account(req.user!.id);
    if (!data) return res.status(404).json(fail('api.account.notFound'));
    res.send(ok('', data));
  } catch (error) {
    logger.error('Błąd GET /account', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/account/profile — nick, nazwa gospodarstwa, awatar, bio. */
accountApi.patch('/profile', async (req, res) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    }
    const userId = req.user!.id;
    const avatarUrl = parsed.data.avatarUrl ?? null;
    if (avatarUrl && !isOwnedPhotoUrl(avatarUrl, userId)) {
      return res.status(400).json(fail('api.account.photoOwnership'));
    }
    // stary awatar (do skasowania pliku, jeśli się zmienił)
    const before = await get_account(userId);
    const result = await update_profile(userId, {
      displayName: parsed.data.displayName,
      farmName: parsed.data.farmName ?? null,
      bio: parsed.data.bio ?? null,
      avatarUrl,
    });
    if (!result.ok) return res.status(result.messageKey === 'api.account.displayNameTaken' ? 409 : 400).json(fail(result.messageKey));

    if (before?.avatarUrl && before.avatarUrl !== result.data.avatarUrl) {
      await deletePhotoFiles(before.avatarUrl).catch((e) => logger.error('unlink starego awatara', { err: e }));
    }
    await writeAudit({ userId, userEmail: result.data.email, action: 'update', entityType: 'user', entityId: userId,
      dataAfter: { profile: true }, ip: req.ip, userAgent: req.get('user-agent') }).catch(() => undefined);

    res.send(ok('api.account.profileSaved', result.data));
  } catch (error) {
    logger.error('Błąd PATCH /account/profile', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/account/password — zmiana hasła + wylogowanie innych sesji. */
accountApi.patch('/password', async (req, res) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    }
    const userId = req.user!.id;
    const auth = await get_user_auth(userId);
    if (!auth) return res.status(404).json(fail('api.account.notFound'));
    const okPass = await verifyPassword(parsed.data.currentPassword, auth.passwordHash);
    if (!okPass) return res.status(400).json(fail('api.account.wrongPassword'));

    await update_password(userId, await hashPassword(parsed.data.newPassword));
    // Rotacja: kasujemy wszystkie sesje, wydajemy nową dla bieżącego urządzenia.
    await revoke_all_user_sessions(userId);
    const refreshRaw = await issue_refresh_token({ userId, ttlDays: env.auth.refreshTtlDays });
    setRefreshCookie(res, refreshRaw);
    const accessToken = signAccessToken({ sub: userId, role: req.user!.role });

    await writeAudit({ userId, userEmail: auth.email, action: 'password_change', entityType: 'user', entityId: userId,
      ip: req.ip, userAgent: req.get('user-agent') }).catch(() => undefined);

    res.send(ok('api.account.passwordChanged', { accessToken }));
  } catch (error) {
    logger.error('Błąd PATCH /account/password', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** DELETE /api/account — nieodwracalne usunięcie konta. */
accountApi.delete('/', async (req, res) => {
  try {
    const parsed = deleteAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    }
    const userId = req.user!.id;
    const auth = await get_user_auth(userId);
    if (!auth) return res.status(404).json(fail('api.account.notFound'));
    if (!(await verifyPassword(parsed.data.currentPassword, auth.passwordHash))) {
      return res.status(400).json(fail('api.account.wrongPassword'));
    }

    await writeAudit({ userId, userEmail: `deleted-${userId}@anon.local`, action: 'account_delete', entityType: 'user',
      entityId: userId, dataBefore: { id: userId }, ip: req.ip, userAgent: req.get('user-agent') }).catch(() => undefined);
    await delete_account(userId); // anonimizuje audit + DELETE (kaskada)

    // Kasujemy WSZYSTKIE pliki rolnika (oferty + awatar).
    await fs.rm(path.join(env.uploadDir, String(userId)), { recursive: true, force: true })
      .catch((e) => logger.error('rm katalogu uploadów przy usunięciu konta', { err: e, userId }));

    clearRefreshCookie(res);
    res.send(ok('api.account.deleted'));
  } catch (error) {
    logger.error('Błąd DELETE /account', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```
WAŻNE — przed implementacją ZWERYFIKUJ realne sygnatury i dostosuj:
- `lib/password.ts`: jak nazywają się funkcje hash/verify (np. `hashPassword`/`verifyPassword` vs inne) — użyj realnych.
- `query/auth/issue_refresh_token.ts`: kształt `IssueRefreshTokenInput` (czy zwraca surowy token? jak w `auth_api` przy login — porównaj z `sendSession`). Dostosuj wywołanie i odbiór `refreshRaw`.
- `query/auth/revoke_all_user_sessions.ts`: sygnatura (userId? czy z wyjątkiem bieżącego?). Tu chcemy skasować WSZYSTKIE i wydać nowy — zgodne.
- `lib/jwt.ts signAccessToken`, `lib/auth-cookie.ts`, `env.auth.refreshTtlDays` — sprawdź realne nazwy.
- `writeAudit` — kształt argumentu (porównaj z użyciem w `create_offer.ts`).

- [ ] **Step 2: Montaż w `server.ts`**

W `backend/src/server.ts` dodaj import `import { accountApi } from './routes/account_api.js';` i montaż obok pozostałych: `app.use('/api/account', accountApi);`.

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 4: Weryfikacja e2e (curl — AUTOR, serwer na :4000)**

```bash
cd /home/maciej/www/ogrodnik/backend
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"tester@prostozpola.local","password":"Tester123!"}' | sed -n 's/.*"accessToken":"\([^"]*\)".*/\1/p')
curl -s http://localhost:4000/api/account -H "Authorization: Bearer $TOKEN"; echo
curl -s -X PATCH http://localhost:4000/api/account/profile -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"displayName":"Tester","farmName":"Gospodarstwo Testowe","bio":"<p>Witaj</p>","avatarUrl":null}'; echo
```
Expected: GET zwraca profil; PATCH `api.account.profileSaved` z danymi. (Pomiń, jeśli serwer nie działa — krok autora.)

- [ ] **Step 5: Checkpoint — autor commituje (B3–B6).**

---

## Task B7: Cron sierot — uwzględnij awatary

**Files:** Modify `backend/src/jobs/cleanup_orphan_photos.ts`.

- [ ] **Step 1: Dołóż `users.avatar_url` do zbioru „referenced"**

Po pobraniu `photos.url` i zbudowaniu `referenced`, dodaj zapytanie o awatary i dołóż je (pełny + miniatura):
```ts
const [avatarRows] = await pool.query<(RowDataPacket & { avatar_url: string })[]>(
  `SELECT avatar_url FROM users WHERE avatar_url IS NOT NULL`,
);
for (const a of avatarRows) {
  referenced.add(stripUploadPrefix(a.avatar_url));
  referenced.add(stripUploadPrefix(thumbUrlOf(a.avatar_url)));
}
```
(Importy `stripUploadPrefix`, `thumbUrlOf` już są w pliku po refaktorze zdjęć.)

- [ ] **Step 2: Typecheck + (opcjonalnie) test joba**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów. (Ręczny test joba jak w planie zdjęć — krok autora, wymaga bazy.)

- [ ] **Step 3: Checkpoint — autor commituje (backend gotowy).**

---

## Task F0: Typy + API konta

**Files:** Modify `frontend/src/api/auth.ts`, `frontend/src/api/uploads.ts`; Create `frontend/src/api/account.ts`.

- [ ] **Step 1: `PublicUser` += `avatarUrl`**

W `frontend/src/api/auth.ts`, w `interface PublicUser` dodaj `avatarUrl: string | null;`.

- [ ] **Step 2: `uploadAvatar` w `uploads.ts`**

W `frontend/src/api/uploads.ts` dodaj (obok `uploadOfferPhoto`):
```ts
/** Wgrywa zdjęcie profilowe (multipart, pole `avatar`). Zwraca względny URL. */
export const uploadAvatar = async (file: File): Promise<string> => {
  const body = new FormData();
  body.append('avatar', file);
  const res = await apiUpload<{ url: string }>('/api/uploads/avatar', body);
  if (!res.data?.url) throw new ApiError(502, 'api.upload.failed');
  return res.data.url;
};
```

- [ ] **Step 3: `api/account.ts`**

Create `frontend/src/api/account.ts`:
```ts
import { apiGet, apiSend, type ApiEnvelope } from './client';
import type { PublicUser } from './auth';

export interface AccountData {
  email: string;
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  bio: string | null;
}

export const getAccount = () => apiGet<AccountData>('/api/account');

export const updateProfile = (input: {
  displayName: string;
  farmName: string | null;
  bio: string | null;
  avatarUrl: string | null;
}): Promise<ApiEnvelope<PublicUser>> => apiSend<PublicUser>('PATCH', '/api/account/profile', input);

export const changePassword = (currentPassword: string, newPassword: string): Promise<ApiEnvelope<{ accessToken: string }>> =>
  apiSend<{ accessToken: string }>('PATCH', '/api/account/password', { currentPassword, newPassword });

export const deleteAccount = (currentPassword: string): Promise<ApiEnvelope<null>> =>
  apiSend<null>('DELETE', '/api/account', { currentPassword });
```
(SPRAWDŹ, że `apiGet`/`apiSend`/`ApiEnvelope` mają takie sygnatury w `api/client.ts`; `apiSend` przyjmuje body dla DELETE — jeśli nie, dostosuj.)

- [ ] **Step 4: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów (poza miejscami uzupełnianymi w F2/F4 — jeśli wystąpią, wynikają z `PublicUser.avatarUrl`).

---

## Task F1: `AvatarUploader` (widok + hook)

**Files:** Create `frontend/src/components/useAvatarUploader.ts`, `frontend/src/components/AvatarUploader.tsx`.

- [ ] **Step 1: Hook**

Create `frontend/src/components/useAvatarUploader.ts`:
```ts
import { useState } from 'react';
import type { FileRejection } from 'react-dropzone';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../api/client';
import { uploadAvatar } from '../api/uploads';
import { useTk } from '../core/i18n/useTk';

export const useAvatarUploader = ({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
}) => {
  const { tk } = useTk();
  const [busy, setBusy] = useState(false);

  const handleDrop = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setBusy(true);
    try {
      onChange(await uploadAvatar(file));
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setBusy(false);
    }
  };

  const handleReject = (rejections: FileRejection[]) => {
    const code = rejections[0]?.errors[0]?.code;
    const key = code === 'file-too-large' ? 'api.upload.tooLarge' : 'api.upload.unsupportedType';
    notifications.show({ color: 'orange', message: tk(key) });
  };

  const remove = () => onChange(null);

  return { busy, handleDrop, handleReject, remove };
};
```

- [ ] **Step 2: Widok**

Create `frontend/src/components/AvatarUploader.tsx`:
```tsx
import { useTranslation } from 'react-i18next';
import { ActionIcon, Avatar, Group, Loader, Text } from '@mantine/core';
import { Dropzone, IMAGE_MIME_TYPE } from '@mantine/dropzone';
import { Camera, X } from 'lucide-react';
import { assetUrl, thumbUrlOf } from '../api/uploads';
import { useAvatarUploader } from './useAvatarUploader';

/** Zdjęcie profilowe (jedno). Podgląd kołowy + zmień/usuń. Kontrolowany value/onChange. */
export const AvatarUploader = ({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
}) => {
  const { t } = useTranslation();
  const { busy, handleDrop, handleReject, remove } = useAvatarUploader({ value, onChange });

  return (
    <Group gap="md" align="center">
      <Avatar src={value ? assetUrl(thumbUrlOf(value)) : null} size={96} radius="50%" />
      <div>
        <Dropzone
          onDrop={(files) => void handleDrop(files)}
          onReject={handleReject}
          accept={IMAGE_MIME_TYPE}
          maxSize={10 * 1024 ** 2}
          loading={busy}
          multiple={false}
          p="sm"
        >
          <Group gap="xs" style={{ pointerEvents: 'none' }}>
            <Camera size={20} />
            <Text fz="sm">{t('account.settings.profile.avatarCta')}</Text>
            {busy && <Loader size="xs" />}
          </Group>
        </Dropzone>
        {value && (
          <ActionIcon variant="subtle" color="red" mt="xs" aria-label={t('account.settings.profile.avatarRemove')} onClick={remove}>
            <X size={16} />
          </ActionIcon>
        )}
      </div>
    </Group>
  );
};
```

- [ ] **Step 3: Typecheck + eslint** (PO F4 — klucze i18n)

Run: `cd frontend && npx tsc --noEmit && npx eslint src/components/AvatarUploader.tsx src/components/useAvatarUploader.ts`
Expected: brak błędów. **Wykonaj Task F4 (i18n) przed tym typecheckiem** (klucze `t(...)` typowane względem słownika).

---

## Task F2: Strona Ustawień + sekcje + hooki

**Files:** Modify `frontend/src/pages/Account/settings/SettingsPage.tsx`; Create `useAccountSettings.ts`, `usePasswordChange.ts`, `useDeleteAccount.ts`, `ProfileSection.tsx`, `PasswordSection.tsx`, `DangerZoneSection.tsx` w tym samym folderze.

- [ ] **Step 1: `useAccountSettings.ts`** (ładowanie + zapis profilu)

Create `frontend/src/pages/Account/settings/useAccountSettings.ts`:
```ts
import { useEffect, useState } from 'react';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../../../api/client';
import { getAccount, updateProfile } from '../../../api/account';
import { useAuth } from '../../../core/auth/auth';
import { useTk } from '../../../core/i18n/useTk';

interface ProfileValues {
  displayName: string;
  farmName: string;
  bio: string;
  avatarUrl: string | null;
}

export const useAccountSettings = () => {
  const { t, tk } = useTk();
  const { setUser } = useAuth();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const form = useForm<ProfileValues>({
    initialValues: { displayName: '', farmName: '', bio: '', avatarUrl: null },
    validate: {
      displayName: (v) => (v.trim().length < 2 ? t('api.validation.displayName.min') : null),
    },
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getAccount();
        if (cancelled) return;
        setEmail(data.email);
        form.setValues({
          displayName: data.displayName,
          farmName: data.farmName ?? '',
          bio: data.bio ?? '',
          avatarUrl: data.avatarUrl,
        });
      } catch (e) {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    if (form.validate().hasErrors) return;
    setSaving(true);
    try {
      const res = await updateProfile({
        displayName: form.values.displayName.trim(),
        farmName: form.values.farmName.trim() || null,
        bio: form.values.bio || null,
        avatarUrl: form.values.avatarUrl,
      });
      if (res.data) setUser(res.data);
      notifications.show({ color: 'green', message: tk(res.message) });
    } catch (e) {
      if (e instanceof ApiError && e.fields) {
        e.fields.forEach((f) => form.setFieldError(f.path as keyof ProfileValues, tk(f.message)));
      } else {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      }
    } finally {
      setSaving(false);
    }
  };

  return { form, email, loading, saving, save };
};
```
(SPRAWDŹ realny kształt `useAuth()` — czy zwraca `setUser`; jeśli nie, dodajemy go w F3 PRZED tym krokiem. Dostosuj.)

- [ ] **Step 2: `usePasswordChange.ts`**

Create `frontend/src/pages/Account/settings/usePasswordChange.ts`:
```ts
import { useState } from 'react';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../../../api/client';
import { changePassword } from '../../../api/account';
import { useAuth } from '../../../core/auth/auth';
import { useTk } from '../../../core/i18n/useTk';

export const usePasswordChange = () => {
  const { t, tk } = useTk();
  const { setAccessToken } = useAuth();
  const [saving, setSaving] = useState(false);
  const form = useForm({
    initialValues: { currentPassword: '', newPassword: '' },
    validate: {
      currentPassword: (v) => (v.length < 1 ? t('api.validation.password.required') : null),
      newPassword: (v) => (v.length < 8 ? t('api.validation.password.min') : null),
    },
  });

  const submit = async () => {
    if (form.validate().hasErrors) return;
    setSaving(true);
    try {
      const res = await changePassword(form.values.currentPassword, form.values.newPassword);
      if (res.data?.accessToken) setAccessToken(res.data.accessToken);
      notifications.show({ color: 'green', message: tk(res.message) });
      form.reset();
    } catch (e) {
      if (e instanceof ApiError && e.fields) {
        e.fields.forEach((f) => form.setFieldError(f.path as 'currentPassword' | 'newPassword', tk(f.message)));
      } else {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      }
    } finally {
      setSaving(false);
    }
  };

  return { form, saving, submit };
};
```
(SPRAWDŹ, jak `AuthContext` trzyma access token i czy ma `setAccessToken`; jeśli nie — dodaj w F3. Po zmianie hasła front podmienia access, refresh-cookie ustawił backend.)

- [ ] **Step 3: `useDeleteAccount.ts`**

Create `frontend/src/pages/Account/settings/useDeleteAccount.ts`:
```ts
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../../../api/client';
import { deleteAccount } from '../../../api/account';
import { useAuth } from '../../../core/auth/auth';
import { useTk } from '../../../core/i18n/useTk';

export const useDeleteAccount = () => {
  const { tk } = useTk();
  const navigate = useNavigate();
  const { clearSession } = useAuth();
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');

  const confirm = async () => {
    setBusy(true);
    try {
      await deleteAccount(password);
      clearSession(); // czyści usera/token w pamięci (refresh-cookie skasował backend)
      notifications.show({ color: 'green', message: tk('api.account.deleted') });
      navigate('/');
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setBusy(false);
    }
  };

  return { password, setPassword, busy, confirm };
};
```
(SPRAWDŹ realną metodę czyszczenia sesji w `AuthContext` — np. istniejące `logout` bez wywołania API, albo dodaj `clearSession` w F3. Po usunięciu konta NIE wołamy `/logout` API, bo konto już nie istnieje — czyścimy tylko stan front + cookie skasował backend.)

- [ ] **Step 4: Sekcje (widoki)**

Create `frontend/src/pages/Account/settings/ProfileSection.tsx`:
```tsx
import { useTranslation } from 'react-i18next';
import { Button, Card, Stack, TextInput, Text, Title } from '@mantine/core';
import { AvatarUploader } from '../../../components/AvatarUploader';
import { OfferDescriptionEditor } from '../../../components/OfferDescriptionEditor';
import { useAccountSettings } from './useAccountSettings';

export const ProfileSection = () => {
  const { t } = useTranslation();
  const { form, email, loading, saving, save } = useAccountSettings();
  if (loading) return null;
  return (
    <Card withBorder radius="lg" padding="lg">
      <Title order={3} c="forest.9" mb="md">{t('account.settings.profile.title')}</Title>
      <Stack gap="md">
        <AvatarUploader value={form.values.avatarUrl} onChange={(url) => form.setFieldValue('avatarUrl', url)} />
        <TextInput label={t('account.settings.profile.email')} value={email} disabled />
        <TextInput label={t('account.settings.profile.displayName')} {...form.getInputProps('displayName')} />
        <TextInput label={t('account.settings.profile.farmName')} {...form.getInputProps('farmName')} />
        <div>
          <Text fz="sm" fw={500} mb={4}>{t('account.settings.profile.bio')}</Text>
          <OfferDescriptionEditor
            value={form.values.bio}
            onChange={(html) => form.setFieldValue('bio', html)}
          />
        </div>
        <Button color="forest.8" radius="xl" loading={saving} onClick={save} style={{ alignSelf: 'flex-start' }}>
          {t('account.settings.profile.save')}
        </Button>
      </Stack>
    </Card>
  );
};
```
(SPRAWDŹ realne propsy `OfferDescriptionEditor` — `value`/`onChange` czy inne; dostosuj.)

Create `frontend/src/pages/Account/settings/PasswordSection.tsx`:
```tsx
import { useTranslation } from 'react-i18next';
import { Button, Card, PasswordInput, Stack, Title } from '@mantine/core';
import { usePasswordChange } from './usePasswordChange';

export const PasswordSection = () => {
  const { t } = useTranslation();
  const { form, saving, submit } = usePasswordChange();
  return (
    <Card withBorder radius="lg" padding="lg">
      <Title order={3} c="forest.9" mb="md">{t('account.settings.password.title')}</Title>
      <Stack gap="md">
        <PasswordInput label={t('account.settings.password.current')} {...form.getInputProps('currentPassword')} />
        <PasswordInput label={t('account.settings.password.new')} {...form.getInputProps('newPassword')} />
        <Button color="forest.8" radius="xl" loading={saving} onClick={submit} style={{ alignSelf: 'flex-start' }}>
          {t('account.settings.password.save')}
        </Button>
      </Stack>
    </Card>
  );
};
```

Create `frontend/src/pages/Account/settings/DangerZoneSection.tsx`:
```tsx
import { useTranslation } from 'react-i18next';
import { Button, Card, Group, Modal, PasswordInput, Stack, Text, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useDeleteAccount } from './useDeleteAccount';

export const DangerZoneSection = () => {
  const { t } = useTranslation();
  const [opened, modal] = useDisclosure(false);
  const { password, setPassword, busy, confirm } = useDeleteAccount();
  return (
    <Card withBorder radius="lg" padding="lg" style={{ borderColor: 'var(--mantine-color-red-4)' }}>
      <Title order={3} c="red.7" mb="xs">{t('account.settings.danger.title')}</Title>
      <Text fz="sm" c="dimmed" mb="md">{t('account.settings.danger.lead')}</Text>
      <Button color="red" variant="light" radius="xl" onClick={modal.open}>
        {t('account.settings.danger.delete')}
      </Button>

      <Modal opened={opened} onClose={modal.close} title={t('account.settings.danger.confirmTitle')} centered radius="lg" size="sm">
        <Text fz="sm" c="dimmed" mb="md">{t('account.settings.danger.confirmBody')}</Text>
        <PasswordInput
          label={t('account.settings.danger.passwordLabel')}
          value={password}
          onChange={(e) => setPassword(e.currentTarget.value)}
        />
        <Group justify="flex-end" mt="lg">
          <Button variant="default" radius="xl" disabled={busy} onClick={modal.close}>
            {t('account.settings.danger.cancel')}
          </Button>
          <Button color="red" radius="xl" loading={busy} disabled={!password} onClick={confirm}>
            {t('account.settings.danger.confirm')}
          </Button>
        </Group>
      </Modal>
    </Card>
  );
};
```

- [ ] **Step 5: `SettingsPage` (kompozycja)**

Replace `frontend/src/pages/Account/settings/SettingsPage.tsx`:
```tsx
import { useTranslation } from 'react-i18next';
import { Stack, Text, Title } from '@mantine/core';
import { ProfileSection } from './ProfileSection';
import { PasswordSection } from './PasswordSection';
import { DangerZoneSection } from './DangerZoneSection';

/** Ustawienia konta (`/konto/ustawienia`): profil, hasło, usunięcie konta. */
export const SettingsPage = () => {
  const { t } = useTranslation();
  return (
    <Stack gap="lg" maw={680}>
      <div>
        <Title order={2} c="forest.9">{t('account.settings.title')}</Title>
        <Text c="dimmed" mt={4}>{t('account.settings.lead')}</Text>
      </div>
      <ProfileSection />
      <PasswordSection />
      <DangerZoneSection />
    </Stack>
  );
};
```

- [ ] **Step 6: Typecheck/eslint/build** (PO F3 i F4)

Run: `cd frontend && npx tsc --noEmit && npx eslint src/pages/Account/settings src/components/AvatarUploader.tsx src/components/useAvatarUploader.ts && npx vite build`
Expected: brak błędów; build OK.

---

## Task F3: AuthContext — `setUser`, `setAccessToken`, `clearSession`

**Files:** Modify `frontend/src/core/auth/AuthContext.tsx`, `frontend/src/core/auth/auth.ts`.

- [ ] **Step 1: Rozszerz typ kontekstu**

W `frontend/src/core/auth/auth.ts` (interfejs kontekstu / `AuthState`) dodaj metody:
```ts
  setUser: (user: PublicUser) => void;
  setAccessToken: (token: string) => void;
  clearSession: () => void;
```
(Sprawdź realny kształt — jeśli access token i user trzymane są w stanie/ref, dodaj odpowiednie settery. `clearSession` = wyczyść usera + token w pamięci BEZ wołania API logout.)

- [ ] **Step 2: Implementacja w `AuthContext.tsx`**

Dodaj funkcje do wartości kontekstu:
```ts
const setUser = (next: PublicUser) => setState((s) => ({ ...s, user: next }));
const setAccessToken = (token: string) => { /* zapis tam, gdzie trzymany jest access (stan/ref) */ };
const clearSession = () => setState({ user: null /*, ... */ });
```
Dostosuj do realnej struktury stanu (`AuthState`) i sposobu trzymania access tokenu (pamięć/ref). Dodaj je do obiektu `value` przekazywanego do providera.

- [ ] **Step 3: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów (poza ewentualnymi z F2 do czasu i18n w F4).

---

## Task F4: Awatar w nagłówku + i18n

**Files:** Modify `frontend/src/pages/Account/AccountProfileHeader.tsx`, `frontend/src/core/locale/locale.ts`.

- [ ] **Step 1: Awatar w `AccountProfileHeader`**

W `AccountProfileHeader.tsx` pokaż awatar usera (z `useAuth().user?.avatarUrl`) obok nicku/nazwy gospodarstwa, fallback gdy brak:
```tsx
import { Avatar } from '@mantine/core';
import { assetUrl, thumbUrlOf } from '../../api/uploads';
// ...
<Avatar src={user?.avatarUrl ? assetUrl(thumbUrlOf(user.avatarUrl)) : null} radius="50%" size={40}>
  {user?.displayName?.[0]?.toUpperCase()}
</Avatar>
```
(Wstaw w istniejący layout nagłówka — sprawdź realny JSX i dołóż `Avatar` spójnie.)

- [ ] **Step 2: i18n**

W `frontend/src/core/locale/locale.ts`, w `account` rozszerz `settings` o pełną podsekcję (zastępując ewentualny sam `title`/`lead`, ale ZACHOWAJ istniejące `title`/`lead`):
```ts
      settings: {
        title: "Ustawienia",
        lead: "Zarządzaj swoim kontem i profilem.",
        profile: {
          title: "Profil",
          email: "E-mail",
          displayName: "Nick (widoczny publicznie)",
          farmName: "Nazwa gospodarstwa",
          bio: "O gospodarstwie",
          avatarCta: "Dodaj / zmień zdjęcie",
          avatarRemove: "Usuń zdjęcie",
          save: "Zapisz profil",
        },
        password: {
          title: "Zmiana hasła",
          current: "Obecne hasło",
          new: "Nowe hasło",
          save: "Zmień hasło",
        },
        danger: {
          title: "Usuń konto",
          lead: "Trwałe usunięcie konta i wszystkich ofert. Tej operacji nie można cofnąć.",
          delete: "Usuń konto",
          confirmTitle: "Na pewno usunąć konto?",
          confirmBody: "Usuniemy Twoje konto, oferty i zdjęcia bezpowrotnie. Potwierdź hasłem.",
          passwordLabel: "Twoje hasło",
          cancel: "Anuluj",
          confirm: "Usuń konto na zawsze",
        },
      },
```
W `api` dodaj podsekcję `account` oraz brakujące klucze:
```ts
    account: {
      profileSaved: "Zapisano profil.",
      passwordChanged: "Hasło zmienione. Inne urządzenia zostały wylogowane.",
      deleted: "Konto zostało usunięte.",
      wrongPassword: "Nieprawidłowe hasło.",
      displayNameTaken: "Ten nick jest już zajęty.",
      photoOwnership: "Nieprawidłowe zdjęcie.",
      photoInvalid: "Nieprawidłowe zdjęcie.",
      notFound: "Nie znaleziono konta.",
    },
```
(`api.upload.*` istnieją z modułu zdjęć — reużywamy.)

- [ ] **Step 3: Typecheck + eslint + build**

Run: `cd frontend && npx tsc --noEmit && npx eslint src/pages/Account src/components/AvatarUploader.tsx src/components/useAvatarUploader.ts src/api/account.ts && npx vite build`
Expected: brak błędów; build OK.

- [ ] **Step 4: Weryfikacja na żywo (AUTOR)**

`/konto/ustawienia`: ustaw awatar (kołowy podgląd + w nagłówku), zmień nick/nazwę/bio → zapisz; spróbuj zająć cudzy nick (błąd). Zmień hasło → komunikat o wylogowaniu innych sesji; wyloguj/zaloguj nowym hasłem. Usuń konto przez modal z hasłem → przekierowanie, konto + oferty + katalog `upload/<id>` znikają.

- [ ] **Step 5: Checkpoint — autor commituje (front gotowy).**

---

## Self-Review (wykonane przy pisaniu planu)

- **Pokrycie specu:** schema (avatar_url/bio/enum) — B0 ✓; processAvatar — B1 ✓; endpoint awatara — B2 ✓; zod profil/hasło/usuń — B3 ✓; PublicUser+sesja avatarUrl — B4 ✓; query users (get/update profile, hasło, delete+anonimizacja) — B5 ✓; router GET/PATCH/PATCH/DELETE + montaż + rm katalogu — B6 ✓; cron avatar — B7 ✓; front api/typy — F0 ✓; AvatarUploader — F1 ✓; strona+sekcje+hooki (profil/hasło/danger) — F2 ✓; AuthContext setUser/setAccessToken/clearSession — F3 ✓; nagłówek+i18n — F4 ✓.
- **Spójność typów:** `AccountData`/`UpdateProfileFields`/`updateProfileSchema` zgodne (displayName, farmName, bio, avatarUrl). `PublicUser.avatarUrl` back↔front. `changePassword` zwraca `{accessToken}` ↔ `setAccessToken`. `deleteAccount` → `clearSession`.
- **Kolejność i18n:** F4 wykonać PRZED typecheckami F1/F2 (typowane `t`). Zaznaczone.
- **Reużycie:** `isOwnedPhotoUrl`/`deletePhotoFiles`/`thumbUrlOf`/`stripUploadPrefix` (offer-image), `useTk`, `OfferDescriptionEditor`, `sanitizeDescription`, helpery auth (`password`,`jwt`,`auth-cookie`,`user`,`audit`), `issue_refresh_token`/`revoke_all_user_sessions`. Brak duplikacji.
- **Krawędzie:** porzucone awatary → cron (B7 uwzględnia avatar_url); zmiana awatara kasuje stary plik (B6); usunięcie konta kasuje cały katalog (B6).
- **Ryzyko sygnatur:** kroki B4/B5/B6/F2/F3 mają jawne noty „SPRAWDŹ realne sygnatury i dostosuj" (password hash/verify, issue_refresh_token, revoke_all_user_sessions, AuthContext, OfferDescriptionEditor) — implementer weryfikuje przed użyciem.
