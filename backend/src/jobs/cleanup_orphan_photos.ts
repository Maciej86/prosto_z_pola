import path from 'node:path';
import { promises as fs } from 'node:fs';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';
import { cronLogger } from '../lib/logger.js';
import { stripUploadPrefix, thumbUrlOf } from '../lib/offer-image.js';

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export const cleanup_orphan_photos = async (): Promise<{ deleted: number }> => {
  const startedAt = Date.now();
  try {
    const [rows] = await pool.query<(RowDataPacket & { url: string })[]>(`SELECT url FROM photos`);
    // Referencje = pełny URL + miniatura (konwencja thumbUrlOf), oba bez prefiksu /upload/.
    const referenced = new Set<string>();
    for (const r of rows) {
      referenced.add(stripUploadPrefix(r.url));
      referenced.add(stripUploadPrefix(thumbUrlOf(r.url)));
    }

    // Uwzględnij awatary — pliki profilowe nie są w tabeli photos, więc bez tego
    // cron kasowałby je jako "osierocone" przy każdym przebiegu.
    const [avatarRows] = await pool.query<(RowDataPacket & { avatar_url: string })[]>(
      `SELECT avatar_url FROM users WHERE avatar_url IS NOT NULL`,
    );
    for (const a of avatarRows) {
      referenced.add(stripUploadPrefix(a.avatar_url));
      referenced.add(stripUploadPrefix(thumbUrlOf(a.avatar_url)));
    }

    let deleted = 0;
    const root = env.uploadDir;
    const userDirs = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
    for (const d of userDirs) {
      if (!d.isDirectory()) continue;
      const dir = path.join(root, d.name);
      const files = await fs.readdir(dir).catch(() => []);
      // Pliki w obrębie jednego katalogu rolnika sprawdzamy/kasujemy równolegle (mniej IO-wait).
      const results = await Promise.all(
        files.map(async (f) => {
          const rel = `${d.name}/${f}`;
          if (referenced.has(rel)) return 0;
          const stat = await fs.stat(path.join(dir, f)).catch(() => null);
          // Świeże pliki (<24 h) zostawiamy — mogą być trwającym/niezapisanym jeszcze uploadem.
          if (!stat || Date.now() - stat.mtimeMs < MAX_AGE_MS) return 0;
          await fs.unlink(path.join(dir, f)).catch(() => undefined);
          return 1;
        }),
      );
      deleted += results.reduce<number>((a, b) => a + b, 0);
    }
    cronLogger.info('cleanup_orphan_photos', { deleted, ms: Date.now() - startedAt });
    return { deleted };
  } catch (error) {
    cronLogger.error('cleanup_orphan_photos — błąd', { err: error, ms: Date.now() - startedAt });
    return { deleted: 0 };
  }
};
