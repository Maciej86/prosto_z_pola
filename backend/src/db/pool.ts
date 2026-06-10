import mysql from 'mysql2/promise';
import { env } from '../config/env.js';

/**
 * Pula połączeń mysql2 (promise API).
 * `namedPlaceholders` pozwala pisać zapytania z :nazwa zamiast `?`.
 */
export const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  charset: 'utf8mb4',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  namedPlaceholders: true,
});
