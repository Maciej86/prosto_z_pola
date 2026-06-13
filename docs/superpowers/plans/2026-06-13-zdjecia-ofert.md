# Zdjęcia ofert — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Zasada repo (CLAUDE.md): Claude/worker NIE commituje.** Kroki „Checkpoint" = miejsce, gdzie AUTOR przegląda i commituje ręcznie. Worker NIE uruchamia `git commit`/`git push`.

**Goal:** Rolnik dodaje do oferty maks. 3 zdjęcia (aparat/galeria/drag&drop), serwer je przetwarza (orientacja, kompresja do WebP, miniatura, usunięcie EXIF/GPS) i zapisuje na dysku; pierwsze = główne (gwiazdka).

**Architecture:** Upload „od razu" — osobny endpoint przyjmuje plik (multer), przetwarza (sharp) do `upload/<userId>/<uuid>.webp` + `_thumb`, zwraca URL. Formularz zbiera URL-e i wysyła z ofertą; zapis oferty rekonsyliuje wiersze `photos` (kasując pliki usuniętych). Pliki serwowane statycznie z `/upload`. Sieroty sprząta dzienny cron.

**Tech Stack:** Express + multer + sharp + mysql2 (backend); React + Mantine + @mantine/dropzone (front). Miniatury i origin wyliczane z konwencji na froncie.

**Spec:** `docs/superpowers/specs/2026-06-13-zdjecia-ofert-design.md`

---

## File Structure

**Backend — tworzone:**
- `backend/src/lib/offer-image.ts` — `thumbUrlOf`, `processOfferPhoto` (sharp), `deletePhotoFiles`.
- `backend/src/lib/__test/offer-image.test.ts`
- `backend/src/routes/uploads_api.ts` — `POST /api/uploads/offer-photo`.
- `backend/src/query/offers/sync_offer_photos.ts` — rekonsyliacja wierszy `photos` + plików.
- `backend/src/jobs/cleanup_orphan_photos.ts` — dzienny cron sierot.

**Backend — modyfikowane:**
- `backend/src/config/env.ts` — `uploadDir`.
- `backend/src/config/schemas.ts` — `photos` w `offerObject`.
- `backend/src/server.ts` — `express.static('/upload')` + montaż `uploadsApi`.
- `backend/src/routes/offers_api.ts` — walidacja własności URL-i w POST/PATCH.
- `backend/src/query/offers/create_offer.ts` — wywołanie `sync_offer_photos`.
- `backend/src/query/offers/update_offer.ts` — wywołanie `sync_offer_photos`.
- `backend/src/query/offers/get_my_offer.ts` — zwraca `photos: string[]`.
- `backend/src/query/offers/list_my_offers.ts` — zwraca `mainPhoto: string | null`.
- `backend/src/query/offers/delete_offer.ts` — kasowanie plików przed usunięciem.
- `backend/src/jobs/scheduler.ts` — rejestracja joba sierot.
- `backend/.gitignore` — `upload/`.

**Frontend — tworzone:**
- `frontend/src/api/uploads.ts` — `uploadOfferPhoto`, `assetUrl`, `thumbUrlOf`.
- `frontend/src/components/OfferPhotosUploader.tsx` — dropzone + miniatury + gwiazdka/usuń.

**Frontend — modyfikowane:**
- `frontend/src/main.tsx` — import `@mantine/dropzone/styles.css`.
- `frontend/src/types/models.ts` — `OfferInput.photos`, `OfferDetail.photos`, `OfferListItem.mainPhoto`.
- `frontend/src/pages/account/useOfferForm.ts` — stan zdjęć + ładowanie + submit.
- `frontend/src/pages/account/tabs/AddOfferTab.tsx` — krok „Zdjęcia".
- `frontend/src/pages/account/OfferPreviewCard.tsx` — zdjęcie główne zamiast emoji.
- `frontend/src/pages/account/tabs/OffersTab.tsx` — miniatura na karcie.
- `frontend/src/core/locale/locale.ts` — `offers.form.photos.*`, `api.upload.*`, `api.validation.offer.photo`.

---

## Task B0: Zależności backendu

**Files:** `backend/package.json`

- [ ] **Step 1: Instalacja**

```bash
cd /home/maciej/www/ogrodnik/backend
npm install multer sharp
npm install -D @types/multer
```
Expected: dopisane do `package.json`, brak błędów.

- [ ] **Step 2: Sanity — czy sharp obsługuje HEIC (libheif)**

```bash
node -e "const s=require('sharp'); console.log('heic in input formats:', !!s.format.heif?.input)"
```
Expected: `true` lub `false`. Zapisz wynik — steruje obsługą HEIC w Task B3 (jeśli `false`, HEIC odrzucamy komunikatem).

- [ ] **Step 3: Checkpoint — autor commituje (package.json + lockfile)**

---

## Task B1: Konfiguracja — `uploadDir`, serwowanie statyczne, gitignore

**Files:** Modify `backend/src/config/env.ts`, `backend/src/server.ts`, `backend/.gitignore`

- [ ] **Step 1: `uploadDir` w env**

W `backend/src/config/env.ts` w obiekcie env, obok `logDir`, dodaj:
```ts
  // Katalog na zdjęcia ofert (serwowany statycznie pod /upload).
  uploadDir: optional('UPLOAD_DIR', 'upload'),
```

- [ ] **Step 2: Serwowanie statyczne + montaż routera uploadów w `server.ts`**

W `backend/src/server.ts` dodaj import obok pozostałych routerów:
```ts
import { uploadsApi } from './routes/uploads_api.js';
```
Po `app.use('/api', offersApi);` dodaj:
```ts
app.use('/api/uploads', uploadsApi);

// Zdjęcia ofert — statycznie, z długim cache (nazwy plików są unikalne/niezmienne).
app.use(
  '/upload',
  express.static(env.uploadDir, { maxAge: '7d', immutable: true, fallthrough: false }),
);
```
(Router `uploadsApi` powstaje w Task B3 — do tego czasu tsc nie przejdzie; to OK, kolejność tasków.)

- [ ] **Step 3: gitignore**

Do `backend/.gitignore` dopisz nową linię:
```
upload/
```

- [ ] **Step 4: Checkpoint — autor commituje** (po Task B3, gdy tsc przejdzie)

---

## Task B2: Biblioteka obróbki zdjęć (`offer-image.ts`) — TDD

**Files:**
- Create: `backend/src/lib/offer-image.ts`
- Test: `backend/src/lib/__test/offer-image.test.ts`

- [ ] **Step 1: Napisz test**

Create `backend/src/lib/__test/offer-image.test.ts`:
```ts
import { describe, it, expect, afterAll } from 'vitest';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import sharp from 'sharp';
import { thumbUrlOf, processOfferPhoto } from '../offer-image';
import { env } from '../../config/env';

describe('thumbUrlOf', () => {
  it('wstawia _thumb przed rozszerzeniem', () => {
    expect(thumbUrlOf('/upload/7/abc.webp')).toBe('/upload/7/abc_thumb.webp');
  });
});

describe('processOfferPhoto', () => {
  const sellerId = 999999; // testowy „użytkownik"
  afterAll(async () => {
    await fs.rm(path.join(env.uploadDir, String(sellerId)), { recursive: true, force: true });
  });

  it('zapisuje WebP pełny + miniaturę i zwraca URL', async () => {
    // sztuczny obraz 2000x1000 (poziomy) → po resize pełne ≤1600, miniatura ≤400
    const buf = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: '#7da890' } })
      .jpeg()
      .toBuffer();

    const { url } = await processOfferPhoto(buf, sellerId);
    expect(url).toMatch(new RegExp(`^/upload/${sellerId}/[0-9a-f-]+\\.webp$`));

    const full = path.join(env.uploadDir, url.replace('/upload/', ''));
    const thumb = full.replace(/\.webp$/, '_thumb.webp');
    const fullMeta = await sharp(full).metadata();
    const thumbMeta = await sharp(thumb).metadata();
    expect(fullMeta.format).toBe('webp');
    expect(fullMeta.width).toBeLessThanOrEqual(1600);
    expect(thumbMeta.width).toBeLessThanOrEqual(400);
  });

  it('odrzuca dane niebędące obrazem', async () => {
    await expect(processOfferPhoto(Buffer.from('to nie obraz'), sellerId)).rejects.toBeTruthy();
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/lib/__test/offer-image.test.ts`
Expected: FAIL (brak modułu `../offer-image`).

- [ ] **Step 3: Implementacja**

Create `backend/src/lib/offer-image.ts`:
```ts
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { logger } from './logger.js';

const FULL_MAX = 1600;
const THUMB_MAX = 400;

/** URL miniatury z URL-a pełnego (konwencja: <name>_thumb.webp). */
export const thumbUrlOf = (url: string): string => url.replace(/\.webp$/, '_thumb.webp');

/**
 * Przetwarza wgrane zdjęcie: prostuje wg EXIF, skaluje (pełne ≤1600 px, miniatura ≤400 px),
 * konwertuje do WebP q80 (sharp przy tym USUWA metadane — GPS/EXIF znikają) i zapisuje
 * dwa pliki do upload/<sellerId>/. Zwraca względny URL pełnego zdjęcia.
 * Rzuca, jeśli wejście nie jest obrazem.
 */
export const processOfferPhoto = async (
  buffer: Buffer,
  sellerId: number,
): Promise<{ url: string }> => {
  const id = randomUUID();
  const dir = path.join(env.uploadDir, String(sellerId));
  await fs.mkdir(dir, { recursive: true });

  const base = sharp(buffer, { failOn: 'error' }).rotate(); // .rotate() = autoorientacja wg EXIF
  await base
    .clone()
    .resize(FULL_MAX, FULL_MAX, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(path.join(dir, `${id}.webp`));
  await base
    .clone()
    .resize(THUMB_MAX, THUMB_MAX, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(path.join(dir, `${id}_thumb.webp`));

  return { url: `/upload/${sellerId}/${id}.webp` };
};

/** Kasuje pliki (pełny + miniatura) dla podanego URL-a. Brak pliku = ignorujemy. */
export const deletePhotoFiles = async (url: string): Promise<void> => {
  const rel = url.replace(/^\/upload\//, '');
  for (const p of [rel, thumbUrlOf(url).replace(/^\/upload\//, '')]) {
    try {
      await fs.unlink(path.join(env.uploadDir, p));
    } catch (e) {
      if ((e as { code?: string }).code !== 'ENOENT') logger.error('unlink zdjęcia', { p, err: e });
    }
  }
};
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/lib/__test/offer-image.test.ts`
Expected: PASS (3 testy).

- [ ] **Step 5: Checkpoint — autor commituje**

---

## Task B3: Endpoint uploadu (`uploads_api.ts`)

**Files:** Create `backend/src/routes/uploads_api.ts`

- [ ] **Step 1: Implementacja**

Create `backend/src/routes/uploads_api.ts`:
```ts
import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireFarmer } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { processOfferPhoto } from '../lib/offer-image.js';

export const uploadsApi = Router();
uploadsApi.use(requireAuth, requireFarmer);

// Plik trzymamy w pamięci (sharp przetworzy buffer). Limit 10 MB, tylko obrazy.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const okType = /^image\/(jpe?g|png|webp|heic|heif)$/.test(file.mimetype);
    cb(null, okType);
  },
});

/** POST /api/uploads/offer-photo — pole `photo`. Zwraca { url } przetworzonego zdjęcia. */
uploadsApi.post('/offer-photo', upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json(fail('api.upload.unsupportedType'));
    const result = await processOfferPhoto(req.file.buffer, req.user!.id);
    res.status(201).json(ok('api.upload.success', result));
  } catch (error) {
    // sharp rzuca m.in. na nie-obrazie lub niewspieranym HEIC (brak libheif).
    logger.error('Błąd /uploads/offer-photo', { error });
    res.status(400).json(fail('api.upload.failed'));
  }
});
```

- [ ] **Step 2: Obsługa limitu multera (za duży plik)**

W tym samym pliku, po trasie, dodaj lokalny error-handler multera (żeby `LIMIT_FILE_SIZE` dał czytelny 400):
```ts
import type { ErrorRequestHandler } from 'express';

const multerError: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json(fail('api.upload.tooLarge'));
  }
  next(err);
};
uploadsApi.use(multerError);
```

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów (router z B1 już się rozwiązuje).

- [ ] **Step 4: Weryfikacja end-to-end (curl)**

Serwer dev auto-przeładuje. Wygeneruj testowy obraz i wgraj:
```bash
cd /home/maciej/www/ogrodnik/backend
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"tester@prostozpola.local","password":"Tester123!"}' | sed -n 's/.*"accessToken":"\([^"]*\)".*/\1/p')
node -e "require('sharp')({create:{width:1800,height:2400,channels:3,background:'#e46245'}}).jpeg().toFile('/tmp/test.jpg').then(()=>console.log('ok'))"
curl -s -X POST http://localhost:4000/api/uploads/offer-photo -H "Authorization: Bearer $TOKEN" -F "photo=@/tmp/test.jpg"; echo
```
Expected: `{"message":"api.upload.success","error":false,"data":{"url":"/upload/<id>/<uuid>.webp"}}` (201).
Sprawdź, że plik i miniatura istnieją oraz że obraz jest dostępny statycznie:
```bash
SELLER=$(mysql -uroot -p"$(grep -E '^MYSQL_PASSWORD=' .env | cut -d= -f2-)" prosto_z_pola_dev -N -e "SELECT id FROM users WHERE email='tester@prostozpola.local'" 2>/dev/null)
ls -la upload/$SELLER/
curl -s -o /dev/null -w "static: %{http_code} %{content_type}\n" "http://localhost:4000/upload/$SELLER/$(ls upload/$SELLER | grep -v _thumb | head -1)"
```
Expected: 2 pliki (pełny + `_thumb`), `static: 200 image/webp`. (Posprzątaj: `rm -rf upload/$SELLER`.)

- [ ] **Step 5: Checkpoint — autor commituje (B1–B3)**

---

## Task B4: Schemat zod — `photos` — TDD

**Files:**
- Modify: `backend/src/config/schemas.ts`
- Test: `backend/src/config/__test/offer-schemas.test.ts`

- [ ] **Step 1: Dopisz testy** (do istniejącego `describe('createOfferSchema')`)

```ts
  it('akceptuje do 3 zdjęć', () => {
    const photos = ['/upload/1/a.webp', '/upload/1/b.webp', '/upload/1/c.webp'];
    expect(createOfferSchema.safeParse({ ...base, photos }).success).toBe(true);
  });

  it('odrzuca więcej niż 3 zdjęcia', () => {
    const photos = ['a', 'b', 'c', 'd'].map((x) => `/upload/1/${x}.webp`);
    expect(createOfferSchema.safeParse({ ...base, photos }).success).toBe(false);
  });
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/config/__test/offer-schemas.test.ts`
Expected: test „odrzuca więcej niż 3" FAIL (pole `photos` jeszcze nieograniczone).

- [ ] **Step 3: Implementacja — dodaj do `offerObject` w `schemas.ts`**

W obiekcie `offerObject`, po `durationDays`, dodaj:
```ts
  // Lista URL-i zdjęć (kolejność = kolejność, [0] = główne). Własność URL-a (czy należy
  // do rolnika) sprawdzamy w trasie POST/PATCH — schemat nie zna sellerId.
  photos: z.array(z.string()).max(3, 'api.validation.offer.photosMax').optional(),
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/config/__test/offer-schemas.test.ts && npx tsc --noEmit`
Expected: PASS; tsc bez błędów.

- [ ] **Step 5: Checkpoint — autor commituje**

---

## Task B5: Rekonsyliacja zdjęć (`sync_offer_photos.ts`)

**Files:** Create `backend/src/query/offers/sync_offer_photos.ts`

- [ ] **Step 1: Implementacja**

Create `backend/src/query/offers/sync_offer_photos.ts`:
```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { deletePhotoFiles } from '../../lib/offer-image.js';

interface UrlRow extends RowDataPacket {
  url: string;
}

/**
 * Ustawia zdjęcia oferty dokładnie na `urls` (kolejność = sort_order, [0] = główne).
 * Tylko URL-e należące do rolnika (`/upload/<sellerId>/…`) — reszta odrzucona dla bezpieczeństwa.
 * Pliki zdjęć usuniętych z listy są kasowane z dysku. Idempotentne.
 */
export const sync_offer_photos = async (
  offerId: number,
  urls: string[],
  sellerId: number,
): Promise<void> => {
  const prefix = `/upload/${sellerId}/`;
  const wanted = urls.filter((u) => u.startsWith(prefix)).slice(0, 3);

  const [rows] = await pool.execute<UrlRow[]>(
    `SELECT url FROM photos WHERE offer_id = :offerId`,
    { offerId },
  );
  const current = rows.map((r) => r.url);

  // Pliki, które wypadły z listy → skasuj z dysku.
  const removed = current.filter((u) => !wanted.includes(u));
  await Promise.all(removed.map((u) => deletePhotoFiles(u)));

  // Przepisujemy wiersze od zera (czysta kolejność). Pliki zachowanych zostają na dysku.
  await pool.execute(`DELETE FROM photos WHERE offer_id = :offerId`, { offerId });
  for (let i = 0; i < wanted.length; i++) {
    await pool.execute(
      `INSERT INTO photos (offer_id, url, sort_order) VALUES (:offerId, :url, :sortOrder)`,
      { offerId, url: wanted[i], sortOrder: i },
    );
  }
  logger.info('sync_offer_photos', { offerId, kept: wanted.length, removed: removed.length });
};
```

- [ ] **Step 2: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task B6: Wpięcie zdjęć w create/update/delete + walidacja własności

**Files:** Modify `create_offer.ts`, `update_offer.ts`, `delete_offer.ts`, `offers_api.ts`

- [ ] **Step 1: `create_offer` — wywołaj sync po INSERT**

W `backend/src/query/offers/create_offer.ts`, dodaj import na górze:
```ts
import { sync_offer_photos } from './sync_offer_photos.js';
```
Po `offerId = result.insertId;` (a przed blokiem audytu) dodaj:
```ts
    try {
      await sync_offer_photos(offerId, input.photos ?? [], ctx.sellerId);
    } catch (e) {
      logger.error('sync_offer_photos (create) nieudany', { err: e, offerId });
    }
```

- [ ] **Step 2: `update_offer` — wywołaj sync po udanym UPDATE**

W `backend/src/query/offers/update_offer.ts` dodaj import:
```ts
import { sync_offer_photos } from './sync_offer_photos.js';
```
Po `if (affected === 0) return fail('api.offers.notFound');` dodaj:
```ts
    try {
      await sync_offer_photos(offerId, input.photos ?? [], ctx.sellerId);
    } catch (e) {
      logger.error('sync_offer_photos (update) nieudany', { err: e, offerId });
    }
```

- [ ] **Step 3: `delete_offer` — skasuj pliki przed usunięciem**

W `backend/src/query/offers/delete_offer.ts` dodaj importy:
```ts
import type { RowDataPacket } from 'mysql2';
import { deletePhotoFiles } from '../../lib/offer-image.js';
```
Przed `DELETE FROM offers …` (po wejściu w `try`) dodaj pobranie i kasowanie plików:
```ts
    const [photoRows] = await pool.execute<(RowDataPacket & { url: string })[]>(
      `SELECT url FROM photos WHERE offer_id = :offerId`,
      { offerId },
    );
    // Pliki kasujemy tylko dla WŁASNEJ oferty — sprawdzamy najpierw, czyja jest.
    const [ownRows] = await pool.execute<(RowDataPacket & { id: number })[]>(
      `SELECT id FROM offers WHERE id = :offerId AND seller_id = :sellerId LIMIT 1`,
      { offerId, sellerId: ctx.sellerId },
    );
    if (ownRows[0]) await Promise.all(photoRows.map((r) => deletePhotoFiles(r.url)));
```
(Wiersze `photos` znikają kaskadą przy `DELETE FROM offers`.)

- [ ] **Step 4: Walidacja własności URL-i w trasach POST/PATCH `offers_api.ts`**

W `backend/src/routes/offers_api.ts`, w handlerze `POST /offers` ORAZ `PATCH /offers/:id`, zaraz po udanym `safeParse` (przed wywołaniem create/update), dodaj:
```ts
    const photos = result.data.photos ?? [];
    if (photos.some((u) => !u.startsWith(`/upload/${req.user!.id}/`))) {
      return res.status(400).json(fail('api.validation.offer.photo'));
    }
```

- [ ] **Step 5: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task B7: Zwracanie zdjęć — `get_my_offer` + `list_my_offers`

**Files:** Modify `get_my_offer.ts`, `list_my_offers.ts`

- [ ] **Step 1: `get_my_offer` — dołącz `photos: string[]`**

W `backend/src/query/offers/get_my_offer.ts`:
- do interfejsu `OfferDetailRow` dodaj: `photos: string[];`
- przed `return { … }` dodaj pobranie zdjęć:
```ts
  const [photoRows] = await pool.execute<(import('mysql2').RowDataPacket & { url: string })[]>(
    `SELECT url FROM photos WHERE offer_id = :offerId ORDER BY sort_order, id`,
    { offerId },
  );
```
- w zwracanym obiekcie dodaj: `photos: photoRows.map((p) => p.url),`

- [ ] **Step 2: `list_my_offers` — dołącz `mainPhoto: string | null`**

W `backend/src/query/offers/list_my_offers.ts`:
- do `MyOfferRow` dodaj: `mainPhoto: string | null;`
- do `DbRow` dodaj: `mainPhoto: string | null;`
- w SQL dodaj LEFT JOIN i kolumnę (główne = `sort_order` 0):
```sql
       LEFT JOIN photos p ON p.offer_id = o.id AND p.sort_order = 0
```
  oraz w SELECT dopisz `p.url AS mainPhoto,` (np. po `o.archived_reason`).
- w mapowaniu dodaj: `mainPhoto: r.mainPhoto,`

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 4: Checkpoint — autor commituje (B4–B7)**

---

## Task B8: Cron sprzątający sieroty

**Files:** Create `backend/src/jobs/cleanup_orphan_photos.ts`; Modify `backend/src/jobs/scheduler.ts`

- [ ] **Step 1: Implementacja joba**

Create `backend/src/jobs/cleanup_orphan_photos.ts`:
```ts
import path from 'node:path';
import { promises as fs } from 'node:fs';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';
import { cronLogger } from '../lib/logger.js';

const MAX_AGE_MS = 24 * 60 * 60 * 1000; // pliki-sieroty młodsze niż 24 h zostawiamy (mogą być w trakcie zapisu)

/**
 * Kasuje pliki z upload/, których NIE ma w `photos.url` i które są starsze niż 24 h
 * (porzucone uploady, których nie wpięto do żadnej oferty). Loguje do cronLogger.
 */
export const cleanup_orphan_photos = async (): Promise<{ deleted: number }> => {
  const startedAt = Date.now();
  try {
    const [rows] = await pool.query<(RowDataPacket & { url: string })[]>(`SELECT url FROM photos`);
    const referenced = new Set<string>();
    for (const r of rows) {
      referenced.add(r.url.replace(/^\/upload\//, '')); // np. "7/abc.webp"
      referenced.add(r.url.replace(/^\/upload\//, '').replace(/\.webp$/, '_thumb.webp'));
    }

    let deleted = 0;
    const root = env.uploadDir;
    const userDirs = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
    for (const d of userDirs) {
      if (!d.isDirectory()) continue;
      const dir = path.join(root, d.name);
      const files = await fs.readdir(dir).catch(() => []);
      for (const f of files) {
        const rel = `${d.name}/${f}`;
        if (referenced.has(rel)) continue;
        const stat = await fs.stat(path.join(dir, f)).catch(() => null);
        if (!stat || Date.now() - stat.mtimeMs < MAX_AGE_MS) continue;
        await fs.unlink(path.join(dir, f)).catch(() => undefined);
        deleted++;
      }
    }
    cronLogger.info('cleanup_orphan_photos', { deleted, ms: Date.now() - startedAt });
    return { deleted };
  } catch (error) {
    cronLogger.error('cleanup_orphan_photos — błąd', { err: error, ms: Date.now() - startedAt });
    return { deleted: 0 };
  }
};
```

- [ ] **Step 2: Rejestracja w schedulerze**

W `backend/src/jobs/scheduler.ts` dodaj import i drugie zadanie:
```ts
import { cleanup_orphan_photos } from './cleanup_orphan_photos.js';
```
W `startScheduler` dodaj (po istniejącym `cron.schedule`):
```ts
  // Codziennie o 3:00 sprzątamy porzucone pliki zdjęć.
  cron.schedule('0 3 * * *', () => {
    void cleanup_orphan_photos();
  });
```
Zaktualizuj log `jobs:` o nową pozycję.

- [ ] **Step 3: Typecheck + weryfikacja joba**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.
Ręczny test (utwórz plik-sierotę z datą sprzed 2 dni, uruchom job):
```bash
cd /home/maciej/www/ogrodnik/backend
mkdir -p upload/999998 && touch -d '2 days ago' upload/999998/sierota.webp
cat > tmp-clean.ts <<'TS'
import { cleanup_orphan_photos } from './src/jobs/cleanup_orphan_photos.js';
console.log(JSON.stringify(await cleanup_orphan_photos())); process.exit(0);
TS
npx tsx tmp-clean.ts
ls upload/999998/ 2>/dev/null && echo "POZOSTAŁ (źle)" || echo "skasowany (ok)"
rm -f tmp-clean.ts; rm -rf upload/999998
```
Expected: `{"deleted":1}`, katalog pusty → „skasowany (ok)".

- [ ] **Step 4: Checkpoint — autor commituje (backend zdjęć gotowy)**

---

## Task F0: Zależności frontu + style dropzone

**Files:** `frontend/package.json`, `frontend/src/main.tsx`

- [ ] **Step 1: Instalacja**

```bash
cd /home/maciej/www/ogrodnik/frontend
npm install @mantine/dropzone
```

- [ ] **Step 2: Import stylów**

W `frontend/src/main.tsx`, po `import '@mantine/tiptap/styles.css';` dodaj:
```ts
import '@mantine/dropzone/styles.css';
```

- [ ] **Step 3: Build sanity**

Run: `cd frontend && npx vite build`
Expected: build OK.

- [ ] **Step 4: Checkpoint — autor commituje (deps)**

---

## Task F1: Typy + API uploadu

**Files:** Modify `frontend/src/types/models.ts`; Create `frontend/src/api/uploads.ts`

- [ ] **Step 1: Typy**

W `frontend/src/types/models.ts`:
- w `OfferInput` dodaj: `photos: string[];`
- w `OfferListItem` dodaj: `mainPhoto: string | null;`
(`OfferDetail extends OfferInput` → `photos` dziedziczy; backend `get_my_offer` zwraca `photos`.)

- [ ] **Step 2: API + helpery**

Create `frontend/src/api/uploads.ts`:
```ts
import { apiUpload } from './client';

/** Pełny URL do zasobu serwowanego przez backend (zdjęcia są pod innym originem niż front w dev). */
export const assetUrl = (relativePath: string): string =>
  `${import.meta.env.VITE_API_URL ?? 'http://localhost:4000'}${relativePath}`;

/** URL miniatury z URL-a pełnego (ta sama konwencja co backend). */
export const thumbUrlOf = (url: string): string => url.replace(/\.webp$/, '_thumb.webp');

/** Wgrywa jedno zdjęcie oferty (multipart). Zwraca względny URL pełnego zdjęcia. */
export const uploadOfferPhoto = async (file: File): Promise<string> => {
  const body = new FormData();
  body.append('photo', file);
  const res = await apiUpload<{ url: string }>('/api/uploads/offer-photo', body);
  return res.data!.url;
};
```

- [ ] **Step 3: Dodaj `apiUpload` w `api/client.ts`**

W `frontend/src/api/client.ts`, po `apiPost`, dodaj wariant na multipart (BEZ `Content-Type` — przeglądarka ustawi `multipart/form-data` z boundary sama):
```ts
/** POST multipart/form-data (upload plików) — zwraca całą kopertę. */
export const apiUpload = <T>(path: string, body: FormData): Promise<ApiEnvelope<T>> =>
  request<T>(path, { method: 'POST', body });
```

- [ ] **Step 4: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów (poza miejscami, które uzupełnią kolejne taski — jeśli wystąpią, wynikają z `OfferInput.photos`; uzupełniane w F3).

---

## Task F2: Komponent `OfferPhotosUploader`

**Files:** Create `frontend/src/components/OfferPhotosUploader.tsx`

- [ ] **Step 1: Implementacja**

Create `frontend/src/components/OfferPhotosUploader.tsx`:
```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Group, Image, Loader, Text, ActionIcon } from '@mantine/core';
import { Dropzone, IMAGE_MIME_TYPE } from '@mantine/dropzone';
import { notifications } from '@mantine/notifications';
import { Star, X, Upload } from 'lucide-react';
import { ApiError } from '../api/client';
import { uploadOfferPhoto, assetUrl, thumbUrlOf } from '../api/uploads';

const MAX = 3;

/**
 * Wgrywanie zdjęć oferty (do 3). Dropzone (drag&drop / aparat / galeria) → upload od razu →
 * miniatura. Pierwszy URL = główny (gwiazdka). Kontrolowany: `value` (URL-e) + `onChange`.
 */
export const OfferPhotosUploader = ({
  value,
  onChange,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
}) => {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const remaining = MAX - value.length;

  const handleDrop = async (files: File[]) => {
    setBusy(true);
    try {
      const next = [...value];
      for (const file of files.slice(0, MAX - next.length)) {
        next.push(await uploadOfferPhoto(file));
      }
      onChange(next);
    } catch (e) {
      notifications.show({
        color: 'red',
        message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
      });
    } finally {
      setBusy(false);
    }
  };

  const setMain = (url: string) => onChange([url, ...value.filter((u) => u !== url)]);
  const remove = (url: string) => onChange(value.filter((u) => u !== url));

  return (
    <div>
      <Group gap="sm" mb={value.length ? 'sm' : 0}>
        {value.map((url, i) => (
          <Box key={url} pos="relative" w={96} h={96}>
            <Image
              src={assetUrl(thumbUrlOf(url))}
              w={96}
              h={96}
              radius="md"
              fit="cover"
              style={{ outline: i === 0 ? '3px solid var(--mantine-color-tomato-6)' : undefined }}
            />
            <ActionIcon
              size="sm"
              radius="xl"
              variant="filled"
              color={i === 0 ? 'tomato' : 'gray'}
              pos="absolute"
              top={4}
              left={4}
              aria-label={t('offers.form.photos.setMain')}
              onClick={() => setMain(url)}
            >
              <Star size={14} fill={i === 0 ? 'currentColor' : 'none'} />
            </ActionIcon>
            <ActionIcon
              size="sm"
              radius="xl"
              variant="filled"
              color="dark"
              pos="absolute"
              top={4}
              right={4}
              aria-label={t('offers.form.photos.remove')}
              onClick={() => remove(url)}
            >
              <X size={14} />
            </ActionIcon>
          </Box>
        ))}
      </Group>

      {remaining > 0 && (
        <Dropzone
          onDrop={handleDrop}
          accept={IMAGE_MIME_TYPE}
          maxSize={10 * 1024 ** 2}
          loading={busy}
          multiple={remaining > 1}
        >
          <Group justify="center" gap="sm" mih={90} style={{ pointerEvents: 'none' }}>
            <Upload size={28} />
            <div>
              <Text fz="sm" fw={500}>
                {t('offers.form.photos.cta')}
              </Text>
              <Text fz="xs" c="dimmed">
                {t('offers.form.photos.hint', { remaining })}
              </Text>
            </div>
            {busy && <Loader size="sm" />}
          </Group>
        </Dropzone>
      )}
    </div>
  );
};
```

- [ ] **Step 2: Typecheck + eslint**

Run: `cd frontend && npx tsc --noEmit && npx eslint src/components/OfferPhotosUploader.tsx`
Expected: brak błędów (klucze i18n dodajemy w F5; tsc kluczy nie sprawdza w `t(... as never)` użytym w hooku, ale tu używamy zwykłego `t('offers.form.photos.*')` — **wykonaj F5 przed tym typecheckiem**, patrz nota niżej).

> **Nota kolejności:** `t()` jest typowane względem słownika. Wykonaj **Task F5 (i18n) przed** typecheckiem F2/F4 — inaczej `tsc` zgłosi nieistniejące klucze. (Ta sama zasada co przy poprzednich modułach.)

---

## Task F3: Integracja z `useOfferForm`

**Files:** Modify `frontend/src/pages/account/useOfferForm.ts`

- [ ] **Step 1: `photos` w stanie formularza**

W `EMPTY` (obiekt `OfferInput`) dodaj: `photos: [],`

- [ ] **Step 2: Ładowanie w edycji**

W efekcie ładującym ofertę `form.setValues(values)` już ustawi `photos` (bo `getMyOffer` zwraca `photos`, a destrukturyzacja `...values` je przenosi). Brak dodatkowej zmiany — potwierdź, że `OfferDetail` ma `photos` (z F1).

- [ ] **Step 3: Submit**

`submit` wysyła `form.values` przez `createOffer`/`updateOffer` — `photos` poleci automatycznie (jest w `OfferInput`). Brak zmian poza tym, że `input` w `submit` powinien zawierać `photos: form.values.photos`. Ponieważ `input = { ...form.values, packageUnit, packageAmount }`, `photos` już tam jest. Potwierdź typecheckiem.

- [ ] **Step 4: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task F4: Krok „Zdjęcia" w formularzu + zdjęcie w podglądzie i na liście

**Files:** Modify `AddOfferTab.tsx`, `OfferPreviewCard.tsx`, `OffersTab.tsx`

- [ ] **Step 1: Krok „Zdjęcia" w `AddOfferTab.tsx`**

Dodaj import:
```ts
import { OfferPhotosUploader } from '../../../components/OfferPhotosUploader';
```
Wstaw NOWY krok między „Co oferujesz?" (krok 1) a „Cena i odbiór". Zmień numery: dotychczasowy krok 2 (Cena) → `no={3}`, krok 3 (Czas) → `no={4}`. Nowy krok:
```tsx
      {/* Krok 2: Zdjęcia */}
      <Step no={2} title={t('offers.form.sections.photos')}>
        <OfferPhotosUploader
          value={form.values.photos}
          onChange={(urls) => form.setFieldValue('photos', urls)}
        />
      </Step>
```

- [ ] **Step 2: Zdjęcie główne w `OfferPreviewCard.tsx`**

Rozszerz `OfferPreviewData` o `mainPhoto?: string | null;`. W `pcardImg` pokaż zdjęcie, gdy jest:
```tsx
      <div className={classes.pcardImg}>
        {data.mainPhoto ? (
          <img
            src={assetUrl(data.mainPhoto)}
            alt=""
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <span>{data.categoryIcon ?? '🧺'}</span>
        )}
        <span className={`${classes.pill} ${classes.pillTomato} ${classes.pcardFlag}`}>
          ● {t('offers.form.preview.available')}
        </span>
      </div>
```
Dodaj import `assetUrl` (`import { assetUrl } from '../../api/uploads';`). W `AddOfferTab` (budowanie `data`) dodaj `mainPhoto: form.values.photos[0] ?? null,`.

- [ ] **Step 3: Miniatura na karcie w `OffersTab.tsx`**

W `OfferCard`, na początku `<Group justify="space-between" …>` (przed `<div style={{ minWidth: 0 }}>`) dodaj miniaturę, gdy istnieje:
```tsx
        {offer.mainPhoto && (
          <Image
            src={assetUrl(thumbUrlOf(offer.mainPhoto))}
            w={56}
            h={56}
            radius="md"
            fit="cover"
            style={{ flexShrink: 0 }}
          />
        )}
```
Dodaj importy: `Image` z `@mantine/core` oraz `import { assetUrl, thumbUrlOf } from '../../api/uploads';`.

- [ ] **Step 4: Typecheck + eslint + build** (PO Task F5)

Run: `cd frontend && npx tsc --noEmit && npx eslint src/pages/account src/components/OfferPhotosUploader.tsx && npx vite build`
Expected: brak błędów; build OK.

---

## Task F5: i18n zdjęć

**Files:** Modify `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: Klucze sekcji + uploadera**

W `offers.form.sections` dodaj: `photos: "Zdjęcia",`
W `offers.form` dodaj podsekcję:
```ts
      photos: {
        cta: "Przeciągnij zdjęcia lub kliknij (aparat / galeria)",
        hint: "Możesz dodać jeszcze {{remaining}} (z 3). Pierwsze jest główne.",
        setMain: "Ustaw jako główne",
        remove: "Usuń zdjęcie",
      },
```

- [ ] **Step 2: Klucze API + walidacji**

W `api` dodaj podsekcję:
```ts
    upload: {
      success: "Zdjęcie dodane.",
      failed: "Nie udało się przetworzyć zdjęcia. Spróbuj inne.",
      tooLarge: "Zdjęcie jest za duże (max 10 MB).",
      unsupportedType: "Nieobsługiwany format zdjęcia.",
    },
```
W `api.validation.offer` dodaj:
```ts
        photosMax: "Możesz dodać maksymalnie 3 zdjęcia.",
        photo: "Nieprawidłowe zdjęcie.",
```

- [ ] **Step 3: Typecheck + build**

Run: `cd frontend && npx tsc --noEmit && npx vite build`
Expected: brak błędów; build OK.

- [ ] **Step 4: Weryfikacja na żywo (autor)**

Zaloguj testera, `/konto/oferty` → „Dodaj ofertę". Krok „Zdjęcia": przeciągnij/zrób zdjęcie (na telefonie aparat/galeria), pojawia się miniatura; dodaj do 3; gwiazdką ustaw główne (ramka); usuń jedno. „Podgląd" pokazuje zdjęcie główne. Opublikuj → na liście karta z miniaturą. Edytuj → zdjęcia wczytane; usuń jedno + zapisz → plik znika z dysku. Usuń ofertę → pliki znikają.

- [ ] **Step 5: Checkpoint — autor commituje (front zdjęć gotowy)**

---

## Self-Review (wykonane przy pisaniu planu)

- **Pokrycie specu:** składowanie/serwowanie — B1 ✓; endpoint+sharp(orientacja/webp/strip EXIF)+HEIC — B2/B3 ✓; unikalne nazwy (uuid) — B2 ✓; rekonsyliacja+kasowanie plików — B5/B6 ✓; walidacja własności URL — B6 ✓; get/list zdjęć — B7 ✓; kasowanie przy usuwaniu oferty — B6 ✓; cron sierot — B8 ✓; dropzone+aparat/galeria+drag&drop — F2 ✓; max 3 + główne (gwiazdka) — F2 ✓; krok formularza+podgląd+lista — F4 ✓; i18n — F5 ✓; gitignore — B1 ✓; testy zod/obróbki — B2/B4 ✓.
- **Spójność typów:** `OfferInput.photos: string[]` (front) ↔ `photos: z.array(string).max(3)` (back) ↔ `sync_offer_photos(urls)` ✓. `get_my_offer.photos: string[]` → `OfferDetail` ✓. `list_my_offers.mainPhoto` ↔ `OfferListItem.mainPhoto` ✓. `thumbUrlOf`/`assetUrl` używane spójnie ✓.
- **Kolejność i18n:** Task F5 wykonać PRZED typecheckami F2/F4 (typowane `t`). Zaznaczone w F2/F4.
- **Placeholdery:** brak — każdy krok ma realny kod/komendę.
- **Krawędzie:** porzucone uploady → cron B8; HEIC zależny od libheif → sanity w B0 + odrzucenie w B3.
