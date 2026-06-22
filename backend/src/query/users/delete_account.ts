import type { PoolConnection } from 'mysql2/promise';
import { pool } from '../../db/pool.js';

/**
 * Anonimizuje dane usuwanego użytkownika (RODO) i kasuje konto — ATOMOWO w transakcji.
 *
 * Gdy wołający poda własne połączenie `existingConn` (już w transakcji), kroki dołączają się
 * do TEJ transakcji — funkcja nie otwiera/commituje/zwalnia jej (właścicielem jest wołający).
 * Dzięki temu admin może w jednej transakcji sprawdzić bezpiecznik „ostatniego admina"
 * (z blokadą wierszy) i usunąć konto, bez okna wyścigu między sprawdzeniem a usunięciem.
 * Bez `existingConn` działa jak dotychczas: bierze połączenie z puli i sam zarządza transakcją.
 *
 * Kolejność ma znaczenie — wszystkie kroki muszą iść PRZED `DELETE FROM users`, bo po
 * usunięciu nie rozpoznamy już, które wiersze należały do tego użytkownika:
 *  1) rozmowy, w których druga strona już nie istnieje (jest NULL) → kasujemy (kaskada
 *     `messages.conversation_id` usuwa ich wiadomości); zostają w nich tylko nasze, zaraz
 *     czyszczone treści, więc nie ma czego trzymać,
 *  2) treść wiadomości tego użytkownika → '' i odpięcie nadawcy (usuwa ewentualny adres/
 *     telefon wklejony w wolny tekst); front pokaże „Wiadomość usunięta" po senderId === null,
 *  3) w rozmowach z żyjącą drugą stroną → odpięcie tylko naszej strony (rozmowa zostaje),
 *  4) opinie autorstwa usuwanego → czyścimy `comment` (RODO) i odpinamy autora; KCIUK (rating)
 *     ZOSTAJE, więc liczniki reputacji rolnika pozostają poprawne (nie trzeba ich przeliczać),
 *  5) anonimizacja e-maila w audycie,
 *  6) `DELETE FROM users` — kaskada FK usuwa oferty/zdjęcia/rezerwacje/tokeny; opinie O tym
 *     użytkowniku (jako rolniku) i jego rozmowy z żyjącymi stronami sprzątają reguły wyżej/FK.
 *
 * Kasowanie plików z dysku robi trasa (poza bazą).
 */
export const delete_account = async (userId: number, existingConn?: PoolConnection): Promise<void> => {
  const conn = existingConn ?? (await pool.getConnection());
  const ownsTx = existingConn === undefined; // tylko gdy sami otworzyliśmy połączenie
  try {
    if (ownsTx) await conn.beginTransaction();

    // 1) Rozmowy, w których druga strona już zniknęła → skasuj wraz z ich wiadomościami.
    await conn.execute(
      `DELETE FROM conversations
        WHERE (customer_id = :userId AND farmer_id   IS NULL)
           OR (farmer_id   = :userId AND customer_id IS NULL)`,
      { userId },
    );

    // 2) Wyczyść treść i odepnij nadawcę (RODO).
    await conn.execute(
      `UPDATE messages SET body = '', sender_id = NULL WHERE sender_id = :userId`,
      { userId },
    );

    // 3) W rozmowach z żyjącą drugą stroną → odepnij tylko naszą stronę (rozmowa zostaje).
    await conn.execute(`UPDATE conversations SET customer_id = NULL WHERE customer_id = :userId`, {
      userId,
    });
    await conn.execute(`UPDATE conversations SET farmer_id = NULL WHERE farmer_id = :userId`, {
      userId,
    });

    // 4) Opinie autorstwa usuwanego → wyczyść komentarz i odepnij autora; kciuk (rating) zostaje.
    await conn.execute(
      `UPDATE reviews SET comment = NULL, author_id = NULL WHERE author_id = :userId`,
      { userId },
    );

    // 5) Anonimizacja audytu.
    await conn.execute(
      `UPDATE audit_log SET user_email = :anon WHERE user_id = :userId`,
      { anon: `deleted-${userId}@anon.local`, userId },
    );

    // 6) Twarde usunięcie konta — reszta przez kaskady FK.
    await conn.execute(`DELETE FROM users WHERE id = :userId`, { userId });

    if (ownsTx) await conn.commit();
  } catch (err) {
    if (ownsTx) await conn.rollback();
    throw err;
  } finally {
    if (ownsTx) conn.release();
  }
};
