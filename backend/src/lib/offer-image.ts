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

  const base = sharp(buffer, { failOn: 'error', limitInputPixels: MAX_INPUT_PIXELS }).rotate();
  await Promise.all([
    base
      .clone()
      .resize(FULL_MAX, FULL_MAX, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(path.join(dir, `${id}.webp`)),
    base
      .clone()
      .resize(THUMB_MAX, THUMB_MAX, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(path.join(dir, `${id}_thumb.webp`)),
  ]);

  return { url: `/upload/${sellerId}/${id}.webp` };
};

/** Kasuje pliki (pełny + miniatura) dla podanego URL-a. Brak pliku = ignorujemy. */
export const deletePhotoFiles = async (url: string): Promise<void> => {
  const rel = url.replace(/^\/upload\//, '');
  for (const p of [rel, thumbUrlOf(url).replace(/^\/upload\//, '')]) {
    try {
      await fs.unlink(path.join(env.uploadDir, p));
    } catch (e) {
      if ((e as { code?: string }).code !== 'ENOENT') logger.error('unlink zdjęcia', { url, p, err: e });
    }
  }
};
