import { pool } from './pool.js';
import { env } from '../config/env.js';

/** Skrypt diagnostyczny: sprawdza, czy Node łączy się z bazą. */
async function main(): Promise<void> {
  try {
    const [ok] = await pool.query('SELECT 1 AS ok');
    const [tables] = await pool.query<any[]>(
      'SELECT COUNT(*) AS liczba FROM information_schema.tables WHERE table_schema = DATABASE()',
    );
    const [categories] = await pool.query<any[]>('SELECT COUNT(*) AS liczba FROM categories');

    console.log(`✅ Połączono z bazą "${env.db.database}" (${env.db.host}:${env.db.port})`);
    console.log(`   SELECT 1 →`, ok);
    console.log(`   Tabel w bazie: ${tables[0].liczba}`);
    console.log(`   Kategorii (seed): ${categories[0].liczba}`);
  } catch (err) {
    console.error('❌ Nie udało się połączyć z bazą:');
    console.error(err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
