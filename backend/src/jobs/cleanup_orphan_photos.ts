import path from 'node:path';
import { promises as fs } from 'node:fs';
import type { RowDataPacket } from 'mysql2';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';
import { cronLogger } from '../lib/logger.js';

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export const cleanup_orphan_photos = async (): Promise<{ deleted: number }> => {
  const startedAt = Date.now();
  try {
    const [rows] = await pool.query<(RowDataPacket & { url: string })[]>(`SELECT url FROM photos`);
    const referenced = new Set<string>();
    for (const r of rows) {
      referenced.add(r.url.replace(/^\/upload\//, ''));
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
