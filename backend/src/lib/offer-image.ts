import path from 'node:path';
import { promises as fs } from 'node:fs';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { logger } from './logger.js';

const FULL_MAX = 1600;
const THUMB_MAX = 400;
const MAX_INPUT_PIXELS = 4000 * 4000; // 16 Mpix — anty-bomba dekompresji (spec: limit wymiarów)

/**
 * Zwraca URL miniatury z URL-a pełnego (konwencja: <name>_thumb.webp).
 * Oczekuje czystego URL-a bez query-string ani fragmentu (#), bo wejście pochodzi z bazy danych.
 */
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

  // Źródło dekodujemy RAZ: prostujemy wg EXIF i skalujemy do pełnego WebP. Miniaturę robimy
  // z gotowego (już małego) pełnego obrazu — drugi decode jest tani, a unikamy dwukrotnego
  // dekodowania dużego oryginału (clone na buforze dekodowałby go ponownie).
  const fullBuffer = await sharp(buffer, { failOn: 'error', limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize(FULL_MAX, FULL_MAX, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  await Promise.all([
    fs.writeFile(path.join(dir, `${id}.webp`), fullBuffer),
    sharp(fullBuffer)
      .resize(THUMB_MAX, THUMB_MAX, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(path.join(dir, `${id}_thumb.webp`)),
  ]);

  return { url: `/upload/${sellerId}/${id}.webp` };
};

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
    // Celowo bez `withoutEnlargement` — awatary są normalizowane do stałego rozmiaru 512×512,
    // żeby każdy awatar miał identyczne wymiary (UI-consistency). Małe zdjęcia są skalowane w górę.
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

/** Ścieżka względna pliku (bez prefiksu `/upload/`), np. „7/abc.webp". */
export const stripUploadPrefix = (url: string): string => url.replace(/^\/upload\//, '');

/** Czy URL należy do katalogu danego rolnika (`/upload/<sellerId>/…`) — sprawdzenie własności. */
export const isOwnedPhotoUrl = (url: string, sellerId: number): boolean =>
  url.startsWith(`/upload/${sellerId}/`);

/** Kasuje pliki (pełny + miniatura) dla podanego URL-a. Brak pliku = ignorujemy. */
export const deletePhotoFiles = async (url: string): Promise<void> => {
  const root = path.resolve(env.uploadDir);
  for (const rel of [stripUploadPrefix(url), stripUploadPrefix(thumbUrlOf(url))]) {
    const target = path.resolve(env.uploadDir, rel);
    // Defense-in-depth: nigdy nie kasuj poza katalogiem uploadów (ochrona przed path traversal,
    // gdyby do bazy trafił spreparowany URL z `..`).
    if (target !== root && !target.startsWith(root + path.sep)) {
      logger.error('deletePhotoFiles: ścieżka poza uploadDir — pomijam', { url, target });
      continue;
    }
    try {
      await fs.unlink(target);
    } catch (e) {
      if ((e as { code?: string }).code !== 'ENOENT') logger.error('unlink zdjęcia', { url, target, err: e });
    }
  }
};
