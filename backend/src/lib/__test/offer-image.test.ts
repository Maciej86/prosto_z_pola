import { describe, it, expect, afterAll } from 'vitest';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import sharp from 'sharp';
import { thumbUrlOf, processOfferPhoto, deletePhotoFiles, processAvatar } from '../offer-image';
import { env } from '../../config/env';

describe('thumbUrlOf', () => {
  it('wstawia _thumb przed rozszerzeniem', () => {
    expect(thumbUrlOf('/upload/7/abc.webp')).toBe('/upload/7/abc_thumb.webp');
  });
});

describe('processOfferPhoto', () => {
  const sellerId = 999999;
  afterAll(async () => {
    await fs.rm(path.join(env.uploadDir, String(sellerId)), { recursive: true, force: true });
  });

  it('zapisuje WebP pełny + miniaturę i zwraca URL', async () => {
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

describe('deletePhotoFiles', () => {
  const sellerId = 888888;
  afterAll(async () => {
    await fs.rm(path.join(env.uploadDir, String(sellerId)), { recursive: true, force: true });
  });

  it('kasuje pełny plik i miniaturę', async () => {
    const buf = await sharp({ create: { width: 100, height: 100, channels: 3, background: '#aabbcc' } })
      .jpeg()
      .toBuffer();
    const { url } = await processOfferPhoto(buf, sellerId);

    const fullPath = path.join(env.uploadDir, url.replace('/upload/', ''));
    const thumbPath = fullPath.replace(/\.webp$/, '_thumb.webp');

    await deletePhotoFiles(url);

    await expect(fs.access(fullPath)).rejects.toThrow();
    await expect(fs.access(thumbPath)).rejects.toThrow();
  });

  it('nie rzuca gdy pliki nie istnieją', async () => {
    await expect(deletePhotoFiles('/upload/888888/nieistniejacy.webp')).resolves.toBeUndefined();
  });
});

describe('processAvatar', () => {
  const userId = 999997;
  afterAll(async () => {
    await fs.rm(path.join(env.uploadDir, String(userId)), { recursive: true, force: true });
  });

  it('tworzy kwadratowy awatar (512) + miniaturę (128) i zwraca URL', async () => {
    const buf = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#7da890' } }).jpeg().toBuffer();
    const { url } = await processAvatar(buf, userId);
    expect(url).toMatch(new RegExp(`^/upload/${userId}/avatar-[0-9a-f-]+\\.webp$`));
    const full = path.join(env.uploadDir, url.replace('/upload/', ''));
    const thumb = full.replace(/\.webp$/, '_thumb.webp');
    const fm = await sharp(full).metadata();
    const tm = await sharp(thumb).metadata();
    expect(fm.format).toBe('webp');
    expect(fm.width).toBe(512); expect(fm.height).toBe(512);
    expect(tm.width).toBe(128); expect(tm.height).toBe(128);
  });

  it('odrzuca dane niebędące obrazem', async () => {
    await expect(processAvatar(Buffer.from('nope'), userId)).rejects.toBeTruthy();
  });
});
