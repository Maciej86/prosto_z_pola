import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/**
 * Lekka weryfikacja istnienia rolnika (do strażnika 404 tras publicznych). `SELECT 1`
 * bez pól ani podzapytań — w przeciwieństwie do `get_public_farmer` nie liczy aktywnych
 * ofert, więc nadaje się do powtarzanych wywołań (np. paginacja opinii).
 */
export const farmer_exists = async (id: number): Promise<boolean> => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT 1 FROM users WHERE id = :id AND role = 'farmer' LIMIT 1`,
    { id },
  );
  return rows.length > 0;
};
