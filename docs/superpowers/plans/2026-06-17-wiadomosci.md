# Moduł „Wiadomości" + wspólny modal logowania — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prywatna korespondencja klient ↔ rolnik — wątek na parę osób, dostępny z oferty i z panelu (`/konto/wiadomosci`), z linkami do ofert (`@`) i licznikiem nieprzeczytanych; przy okazji wspólny modal „Nie jesteś zalogowany" dla rezerwacji i wiadomości.

**Architecture:** Backend wzoruje się 1:1 na module rezerwacji — surowy SQL (mysql2), trasa `messages_api.ts` za `requireAuth`, zapytania w `query/messages/*`, koperta `ok/fail`. Dwie nowe tabele: `conversations` (jeden wątek na parę `customer_id`+`farmer_id`) i `messages`. Front: hooki trzymają logikę, komponenty tylko prezentują; i18n pod kluczem `messages.*` i `auth.required.*`. Świeżość bez WebSocketów — polling.

**Tech Stack:** Express + mysql2 + TypeScript + zod (backend); React + Vite + Mantine + react-i18next + react-router (frontend); Vitest (testy).

**Ważne (CLAUDE.md):** Autor commituje i pushuje **ręcznie po review**. Kroki „Commit" w tym planie wykonuje **autor** — agent ich nie odpala. Po każdym etapie agent zostawia działający, zweryfikowany kod.

**Weryfikacja (zamiast uruchamiania przeglądarki):**
- backend: `cd backend && npx tsc --noEmit && npx vitest run`
- frontend: `cd frontend && npx tsc -b && npx eslint src && npx vite build`
  (uwaga z pamięci: `tsc -b`, nie `tsc --noEmit` — root tsconfig to solucja z references).

---

## Struktura plików

**Backend (nowe):**
- `backend/db/schema.sql` — dopisać tabele `conversations`, `messages` (modyfikacja).
- `backend/src/config/schemas.ts` — `sendMessageSchema` (modyfikacja).
- `backend/src/query/messages/conversation_select.ts` — wspólne typy + mapowanie wierszy.
- `backend/src/query/messages/send_message.ts` — find-or-create wątek + insert wiadomości.
- `backend/src/query/messages/list_conversations.ts` — lista czatów (unread-first).
- `backend/src/query/messages/get_messages.ts` — historia + oznaczenie przeczytania.
- `backend/src/query/messages/unread_count.ts` — licznik do plakietki.
- `backend/src/query/messages/list_mentionable_offers.ts` — oferty rolnika do `@`.
- `backend/src/routes/messages_api.ts` — trasy.
- `backend/src/server.ts` — montaż trasy (modyfikacja).
- testy: `backend/src/query/messages/__test/*.test.ts`, `backend/src/config/__test/message-schemas.test.ts`.

**Frontend (nowe):**
- `frontend/src/types/models.ts` — typy `Message`, `ConversationSummary`, `OfferMention`, `MentionableOffer` (modyfikacja).
- `frontend/src/api/messages.ts` — klient API.
- `frontend/src/core/locale/locale.ts` — klucze `messages.*`, `auth.required.*` (modyfikacja).
- `frontend/src/components/AuthRequiredModal/AuthRequiredModal.tsx` — wspólny modal.
- `frontend/src/hooks/useAuthGate.ts` — bramka logowania + test.
- `frontend/src/core/format/mentions.tsx` — parser tokenów `[[offer:ID]]` → linki + test.
- `frontend/src/pages/Offers/MessageModal.tsx`, `frontend/src/pages/Offers/useStartMessage.ts`.
- `frontend/src/pages/Offers/detail/SellerCard.tsx`, `useReserve.ts`, `OfferPage.tsx` (modyfikacje).
- `frontend/src/pages/Account/nav.ts`, `AccountNav.tsx` (modyfikacje + plakietka).
- `frontend/src/hooks/useUnreadCount.ts`.
- `frontend/src/core/router.tsx` (modyfikacja — trasy).
- `frontend/src/pages/Account/messages/` — `MessagesPage.tsx`, `useConversations.ts`,
  `ConversationListItem.tsx`, `ConversationView.tsx`, `useConversation.ts`,
  `MessageBubble.tsx`, `MessageComposer.tsx`, `useOfferMentions.ts`,
  `Messages.module.css`.

**Decyzje upraszczające (świadome):**
- **Lista czatów nie jest paginowana** (zwracamy do 200, sort: nieprzeczytane → po dacie). Paginacja kursorowa dotyczy tylko historii wiadomości w jednym czacie. Osoba ma realnie kilka–kilkanaście wątków.
- **Wzmianki ofert** backend rozwiązuje przy odczycie i dokleja do każdej wiadomości pole `mentions: {id, title|null}[]`; front renderuje token na link, `null` → „oferta niedostępna".
- Polling: historia otwartego czatu co 5 s, licznik nieprzeczytanych co 30 s.

---

## Task 1: Tabele w bazie (`conversations`, `messages`)

**Files:**
- Modify: `backend/db/schema.sql` (dodać po bloku `reservations`, przed `reviews`)

- [ ] **Step 1: Dopisać definicje tabel**

W `backend/db/schema.sql` po tabeli `reservations` (przed `-- REVIEWS`) wstaw:

```sql
-- ------------------------------------------------------------
--  CONVERSATIONS (prywatne czaty klient ↔ rolnik)
--  Jeden wątek na parę osób (UNIQUE). `farmer_id` = sprzedawca, do którego
--  pisano z jego oferty; `customer_id` = inicjator. Nieprzeczytane liczymy
--  porównując created_at wiadomości z *_last_read_at danej strony.
-- ------------------------------------------------------------
CREATE TABLE conversations (
  id                     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id            BIGINT UNSIGNED NOT NULL,
  farmer_id              BIGINT UNSIGNED NOT NULL,
  last_message_at        DATETIME        NULL,
  customer_last_read_at  DATETIME        NULL,
  farmer_last_read_at    DATETIME        NULL,
  created_at             TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_conversations_customer FOREIGN KEY (customer_id)
      REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_conversations_farmer FOREIGN KEY (farmer_id)
      REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_conversations_not_self CHECK (customer_id <> farmer_id),
  UNIQUE KEY uq_conversations_pair (customer_id, farmer_id),
  KEY idx_conversations_customer (customer_id, last_message_at),
  KEY idx_conversations_farmer (farmer_id, last_message_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  MESSAGES (pojedyncze wiadomości w czacie; czysty tekst do 2000 znaków)
--  Wzmianki ofert trzymamy w treści jako token [[offer:ID]] — przy odczycie
--  zamieniane na link z aktualnym tytułem oferty.
-- ------------------------------------------------------------
CREATE TABLE messages (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  conversation_id BIGINT UNSIGNED NOT NULL,
  sender_id       BIGINT UNSIGNED NOT NULL,
  body            VARCHAR(2000)   NOT NULL,
  created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id)
      REFERENCES conversations (id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id)
      REFERENCES users (id) ON DELETE CASCADE,
  KEY idx_messages_conversation_created (conversation_id, created_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

- [ ] **Step 2: Przeładować schemat do bazy dev**

Run: `cd backend && npm run db:reset` (jeśli istnieje skrypt resetu) **lub** ręcznie:
`mysql -u <user> -p prosto_z_pola_dev < db/schema.sql`
Expected: brak błędów, tabele `conversations` i `messages` istnieją.

> Po resecie znikają konta testowe — odtwórz je wg „Konto testowe (dev)" w CLAUDE.md.

- [ ] **Step 3: Sprawdzić strukturę**

Run: `mysql -u <user> -p prosto_z_pola_dev -e "SHOW TABLES LIKE '%message%'; SHOW TABLES LIKE '%conversation%';"`
Expected: obie tabele na liście.

- [ ] **Step 4: Commit (autor, ręcznie)**

```bash
git add backend/db/schema.sql
git commit -m "feat(db): tabele conversations + messages"
```

---

## Task 2: Schemat walidacji wiadomości (zod)

**Files:**
- Modify: `backend/src/config/schemas.ts`
- Test: `backend/src/config/__test/message-schemas.test.ts`

- [ ] **Step 1: Test (failing)**

Utwórz `backend/src/config/__test/message-schemas.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { sendMessageSchema } from '../schemas';

describe('sendMessageSchema', () => {
  it('przyjmuje wiadomość z offerId', () => {
    const r = sendMessageSchema.safeParse({ offerId: 5, body: 'Cześć' });
    expect(r.success).toBe(true);
  });

  it('przyjmuje wiadomość z conversationId', () => {
    const r = sendMessageSchema.safeParse({ conversationId: 3, body: 'Hej' });
    expect(r.success).toBe(true);
  });

  it('odrzuca pustą treść', () => {
    const r = sendMessageSchema.safeParse({ offerId: 5, body: '   ' });
    expect(r.success).toBe(false);
  });

  it('odrzuca brak celu (ani offerId, ani conversationId)', () => {
    const r = sendMessageSchema.safeParse({ body: 'Hej' });
    expect(r.success).toBe(false);
  });

  it('odrzuca treść > 2000 znaków', () => {
    const r = sendMessageSchema.safeParse({ offerId: 5, body: 'x'.repeat(2001) });
    expect(r.success).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `cd backend && npx vitest run src/config/__test/message-schemas.test.ts`
Expected: FAIL — `sendMessageSchema` nie istnieje.

- [ ] **Step 3: Implementacja schematu**

W `backend/src/config/schemas.ts` na końcu pliku dopisz:

```ts
/**
 * Wysłanie wiadomości. Cel: ALBO istniejący wątek (`conversationId`, pisanie z panelu),
 * ALBO oferta (`offerId`, pisanie ze strony oferty — wątek znajdziemy/utworzymy, a do
 * treści doklei się token oferty). Dokładnie jeden z dwóch musi być podany.
 * Treść: czysty tekst, niepusty po trim, do 2000 znaków. `message` = KLUCZ i18n.
 */
export const sendMessageSchema = z
  .object({
    offerId: z.number().int().positive().optional(),
    conversationId: z.number().int().positive().optional(),
    body: z.string().trim().min(1, 'api.validation.message.required').max(2000, 'api.validation.message.max'),
  })
  .refine((d) => (d.offerId != null) !== (d.conversationId != null), {
    message: 'api.validation.message.targetRequired',
    path: ['body'],
  });
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
```

- [ ] **Step 4: Uruchom — ma przejść**

Run: `cd backend && npx vitest run src/config/__test/message-schemas.test.ts`
Expected: PASS (5 testów).

- [ ] **Step 5: Commit (autor)**

```bash
git add backend/src/config/schemas.ts backend/src/config/__test/message-schemas.test.ts
git commit -m "feat(api): schemat walidacji wysyłania wiadomości"
```

---

## Task 3: Wspólne typy i mapowanie wierszy (`conversation_select.ts`)

**Files:**
- Create: `backend/src/query/messages/conversation_select.ts`

- [ ] **Step 1: Implementacja**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Pojedyncza wzmianka oferty rozwiązana z tokenu [[offer:ID]] (title=null gdy oferta zniknęła). */
export interface OfferMention {
  id: number;
  title: string | null;
}

/** Wiadomość zwracana do frontu. `mentions` = oferty wspomniane w `body`. */
export interface MessageRow {
  id: number;
  conversationId: number;
  senderId: number;
  body: string;
  createdAt: string;
  mentions: OfferMention[];
}

/** Podsumowanie czatu na liście (druga strona + podgląd + licznik nieprzeczytanych). */
export interface ConversationSummary {
  id: number;
  otherId: number;
  otherDisplayName: string;
  otherFarmName: string | null;
  otherAvatarUrl: string | null;
  otherRole: 'farmer' | 'customer' | 'admin';
  lastBody: string | null;
  lastSenderId: number | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

export interface MessageDbRow extends RowDataPacket {
  id: number;
  conversationId: number;
  senderId: number;
  body: string;
  createdAt: string | Date;
}

const MENTION_RE = /\[\[offer:(\d+)\]\]/g;

/** Wyciąga unikalne ID ofert wspomnianych w treściach (token [[offer:ID]]). */
export const collectMentionIds = (bodies: string[]): number[] => {
  const ids = new Set<number>();
  for (const body of bodies) {
    for (const m of body.matchAll(MENTION_RE)) ids.add(Number(m[1]));
  }
  return [...ids];
};

/** Pobiera tytuły ofert po ID (jedno zapytanie IN). Zwraca mapę id→tytuł. */
export const fetchOfferTitles = async (ids: number[]): Promise<Map<number, string>> => {
  const map = new Map<number, string>();
  if (ids.length === 0) return map;
  const placeholders = ids.map(() => '?').join(',');
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, title FROM offers WHERE id IN (${placeholders})`,
    ids,
  );
  for (const r of rows) map.set(r.id as number, r.title as string);
  return map;
};

/** Mapuje wiersze wiadomości na MessageRow, dorabiając `mentions` z mapy tytułów. */
export const mapMessageRows = (rows: MessageDbRow[], titles: Map<number, string>): MessageRow[] =>
  rows.map((r) => {
    const ids = collectMentionIds([r.body]);
    return {
      id: r.id,
      conversationId: r.conversationId,
      senderId: r.senderId,
      body: r.body,
      createdAt: new Date(r.createdAt).toISOString(),
      mentions: ids.map((id) => ({ id, title: titles.get(id) ?? null })),
    };
  });
```

- [ ] **Step 2: Sprawdź typy**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 3: Commit (autor)**

```bash
git add backend/src/query/messages/conversation_select.ts
git commit -m "feat(api): wspólne typy i mapowanie wiadomości"
```

---

## Task 4: Wysłanie wiadomości (`send_message.ts`)

**Files:**
- Create: `backend/src/query/messages/send_message.ts`
- Test: `backend/src/query/messages/__test/send_message.test.ts`

- [ ] **Step 1: Implementacja**

```ts
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { SendMessageInput } from '../../config/schemas.js';

export interface SendMessageContext {
  senderId: number;
  userEmail: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

interface OfferRow extends RowDataPacket {
  seller_id: number;
}
interface ConvRow extends RowDataPacket {
  id: number;
  customer_id: number;
  farmer_id: number;
}

/**
 * Ustala wątek dla wiadomości z OFERTY: nadawca = customer (inicjator),
 * sprzedawca oferty = farmer. Znajdź-lub-utwórz po parze (UNIQUE). Doklejamy
 * token oferty do treści. Zwraca { conversationId, body } albo kopertę błędu.
 */
const resolveFromOffer = async (
  offerId: number,
  body: string,
  senderId: number,
): Promise<{ conversationId: number; body: string } | ApiEnvelope<null>> => {
  const [offers] = await pool.execute<OfferRow[]>(
    `SELECT seller_id FROM offers WHERE id = :offerId LIMIT 1`,
    { offerId },
  );
  const seller = offers[0]?.seller_id;
  if (!seller) return fail('api.messages.offerUnavailable');
  if (seller === senderId) return fail('api.messages.ownOffer');

  // INSERT ... ON DUPLICATE: gwarantuje jeden wątek na parę (customer=nadawca, farmer=sprzedawca).
  await pool.execute<ResultSetHeader>(
    `INSERT INTO conversations (customer_id, farmer_id)
       VALUES (:customerId, :farmerId)
       ON DUPLICATE KEY UPDATE id = id`,
    { customerId: senderId, farmerId: seller },
  );
  const [convs] = await pool.execute<ConvRow[]>(
    `SELECT id FROM conversations WHERE customer_id = :customerId AND farmer_id = :farmerId LIMIT 1`,
    { customerId: senderId, farmerId: seller },
  );
  const conversationId = convs[0]!.id;
  // Token oferty na początku treści (front zamieni na link z tytułem).
  return { conversationId, body: `[[offer:${offerId}]]\n${body}` };
};

/** Sprawdza, że nadawca jest uczestnikiem wątku z panelu. */
const resolveFromConversation = async (
  conversationId: number,
  senderId: number,
): Promise<{ conversationId: number } | ApiEnvelope<null>> => {
  const [convs] = await pool.execute<ConvRow[]>(
    `SELECT id, customer_id, farmer_id FROM conversations WHERE id = :id LIMIT 1`,
    { id: conversationId },
  );
  const c = convs[0];
  if (!c || (c.customer_id !== senderId && c.farmer_id !== senderId)) {
    return fail('api.messages.conversationNotFound');
  }
  return { conversationId };
};

/**
 * Wysyła wiadomość. Z oferty (`offerId`) znajduje/tworzy wątek i dokleja token oferty;
 * z panelu (`conversationId`) dopisuje do istniejącego wątku. Aktualizuje `last_message_at`.
 * Zwraca kopertę z { conversationId, messageId }.
 */
export const send_message = async (
  input: SendMessageInput,
  ctx: SendMessageContext,
): Promise<ApiEnvelope<{ conversationId: number; messageId: number } | null>> => {
  try {
    let conversationId: number;
    let body = input.body.trim();

    if (input.offerId != null) {
      const r = await resolveFromOffer(input.offerId, body, ctx.senderId);
      if ('error' in r) return r;
      conversationId = r.conversationId;
      body = r.body;
    } else {
      const r = await resolveFromConversation(input.conversationId!, ctx.senderId);
      if ('error' in r) return r;
      conversationId = r.conversationId;
    }

    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO messages (conversation_id, sender_id, body)
         VALUES (:conversationId, :senderId, :body)`,
      { conversationId, senderId: ctx.senderId, body },
    );
    const messageId = result.insertId;

    await pool.execute<ResultSetHeader>(
      `UPDATE conversations SET last_message_at = NOW() WHERE id = :id`,
      { id: conversationId },
    );

    try {
      await writeAudit({
        userId: ctx.senderId,
        userEmail: ctx.userEmail,
        action: 'create',
        entityType: 'message',
        entityId: messageId,
        dataAfter: { conversationId }, // bez treści — minimalizacja danych
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt send_message nieudany', { err: e, messageId });
    }

    return ok('api.messages.sent', { conversationId, messageId });
  } catch (error) {
    logger.error('Błąd send_message', { error });
    return fail('api.server.error');
  }
};
```

- [ ] **Step 2: Test (wymaga bazy dev — integracyjny)**

Utwórz `backend/src/query/messages/__test/send_message.test.ts`. Zakłada działającą bazę dev z kontem testowym (rolnik) i jego AKTYWNĄ ofertą. Jeśli w repo testy zapytań są pomijane bez bazy — pomiń ten plik i polegaj na ręcznej weryfikacji w Step 4.

```ts
import { describe, it, expect } from 'vitest';
import { send_message } from '../send_message';
import { pool } from '../../../db/pool';

// Pobiera ID rolnika testowego, ID dowolnego klienta i ID aktywnej oferty rolnika.
const ctxIds = async () => {
  const [[farmer]] = (await pool.query(
    `SELECT id FROM users WHERE email = 'tester@prostozpola.local'`,
  )) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(
    `SELECT id FROM users WHERE email = 'klient@prostozpola.local'`,
  )) as [{ id: number }[], unknown];
  const [[offer]] = (await pool.query(
    `SELECT id FROM offers WHERE seller_id = ? AND status = 'active' LIMIT 1`,
    [farmer.id],
  )) as [{ id: number }[], unknown];
  return { farmerId: farmer.id, customerId: customer.id, offerId: offer.id };
};

describe('send_message', () => {
  it('z oferty: tworzy wątek i dokleja token oferty', async () => {
    const { customerId, offerId } = await ctxIds();
    const env = await send_message({ offerId, body: 'Dzień dobry' }, { senderId: customerId, userEmail: null });
    expect(env.error).toBe(false);
    expect(env.data?.conversationId).toBeGreaterThan(0);
    const [[msg]] = (await pool.query(
      `SELECT body FROM messages WHERE id = ?`,
      [env.data!.messageId],
    )) as [{ body: string }[], unknown];
    expect(msg.body).toContain(`[[offer:${offerId}]]`);
  });

  it('z oferty do własnej oferty: odmawia', async () => {
    const { farmerId, offerId } = await ctxIds();
    const env = await send_message({ offerId, body: 'test' }, { senderId: farmerId, userEmail: null });
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.messages.ownOffer');
  });
});
```

- [ ] **Step 3: Uruchom test**

Run: `cd backend && npx vitest run src/query/messages/__test/send_message.test.ts`
Expected: PASS (lub świadomie pominięty, jeśli brak bazy — wtedy Step 4).

- [ ] **Step 4: Weryfikacja typów**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 5: Commit (autor)**

```bash
git add backend/src/query/messages/send_message.ts backend/src/query/messages/__test/send_message.test.ts
git commit -m "feat(api): wysyłanie wiadomości (find-or-create wątek)"
```

---

## Task 5: Lista czatów (`list_conversations.ts`)

**Files:**
- Create: `backend/src/query/messages/list_conversations.ts`

- [ ] **Step 1: Implementacja**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { ConversationSummary } from './conversation_select.js';

interface SummaryDbRow extends RowDataPacket {
  id: number;
  otherId: number;
  otherDisplayName: string;
  otherFarmName: string | null;
  otherAvatarUrl: string | null;
  otherRole: ConversationSummary['otherRole'];
  lastBody: string | null;
  lastSenderId: number | null;
  lastMessageAt: string | Date | null;
  unreadCount: number;
}

/**
 * Lista czatów zalogowanego użytkownika. Dla każdego: druga strona, podgląd ostatniej
 * wiadomości i liczba nieprzeczytanych (wiadomości od drugiej strony nowsze niż mój
 * *_last_read_at). Sort: NIEPRZECZYTANE najpierw, potem po dacie ostatniej wiadomości.
 * Bez paginacji (cap 200) — realnie wątków jest mało.
 */
export const list_conversations = async (me: number): Promise<ConversationSummary[]> => {
  const [rows] = await pool.execute<SummaryDbRow[]>(
    `SELECT
        c.id AS id,
        CASE WHEN c.customer_id = :me THEN c.farmer_id ELSE c.customer_id END AS otherId,
        ou.display_name AS otherDisplayName,
        ou.farm_name AS otherFarmName,
        ou.avatar_url AS otherAvatarUrl,
        ou.role AS otherRole,
        lm.body AS lastBody,
        lm.sender_id AS lastSenderId,
        c.last_message_at AS lastMessageAt,
        (SELECT COUNT(*) FROM messages m
           WHERE m.conversation_id = c.id
             AND m.sender_id <> :me
             AND ((c.customer_id = :me AND (c.customer_last_read_at IS NULL OR m.created_at > c.customer_last_read_at))
               OR (c.farmer_id   = :me AND (c.farmer_last_read_at   IS NULL OR m.created_at > c.farmer_last_read_at)))
        ) AS unreadCount
       FROM conversations c
       JOIN users ou ON ou.id = (CASE WHEN c.customer_id = :me THEN c.farmer_id ELSE c.customer_id END)
       LEFT JOIN messages lm ON lm.id = (
         SELECT m2.id FROM messages m2 WHERE m2.conversation_id = c.id
          ORDER BY m2.created_at DESC, m2.id DESC LIMIT 1
       )
      WHERE c.customer_id = :me OR c.farmer_id = :me
      ORDER BY (unreadCount > 0) DESC, c.last_message_at DESC, c.id DESC
      LIMIT 200`,
    { me },
  );
  return rows.map((r) => ({
    id: r.id,
    otherId: r.otherId,
    otherDisplayName: r.otherDisplayName,
    otherFarmName: r.otherFarmName,
    otherAvatarUrl: r.otherAvatarUrl,
    otherRole: r.otherRole,
    lastBody: r.lastBody,
    lastSenderId: r.lastSenderId,
    lastMessageAt: r.lastMessageAt ? new Date(r.lastMessageAt).toISOString() : null,
    unreadCount: Number(r.unreadCount),
  }));
};
```

- [ ] **Step 2: Weryfikacja typów**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 3: Commit (autor)**

```bash
git add backend/src/query/messages/list_conversations.ts
git commit -m "feat(api): lista czatów (nieprzeczytane na górze)"
```

---

## Task 6: Historia wiadomości + oznaczenie przeczytania (`get_messages.ts`)

**Files:**
- Create: `backend/src/query/messages/get_messages.ts`

- [ ] **Step 1: Implementacja**

```ts
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';
import {
  collectMentionIds,
  fetchOfferTitles,
  mapMessageRows,
  type MessageDbRow,
  type MessageRow,
} from './conversation_select.js';

interface ConvRow extends RowDataPacket {
  customer_id: number;
  farmer_id: number;
}

/**
 * Historia czatu, najnowsze pierwsze, stronami (kursor po created_at,id). Tylko uczestnik.
 * Skutek uboczny: ustawia mój *_last_read_at = NOW() (otwarcie czatu = przeczytanie).
 * Zwraca null, gdy wątek nie istnieje lub użytkownik nie jest uczestnikiem (trasa → 404).
 */
export const get_messages = async (
  conversationId: number,
  me: number,
  cursor: Cursor | null = null,
  limit = 30,
): Promise<Page<MessageRow> | null> => {
  const [convs] = await pool.execute<ConvRow[]>(
    `SELECT customer_id, farmer_id FROM conversations WHERE id = :id LIMIT 1`,
    { id: conversationId },
  );
  const c = convs[0];
  if (!c || (c.customer_id !== me && c.farmer_id !== me)) return null;

  const lim = clampLimit(limit);
  const cur = cursor
    ? {
        sql: ' AND (m.created_at < :cv OR (m.created_at = :cv AND m.id < :cid))',
        params: { cv: new Date(cursor.value), cid: cursor.id },
      }
    : { sql: '', params: {} as Record<string, unknown> };

  const [rows] = await pool.execute<MessageDbRow[]>(
    `SELECT m.id AS id, m.conversation_id AS conversationId, m.sender_id AS senderId,
            m.body AS body, m.created_at AS createdAt
       FROM messages m
      WHERE m.conversation_id = :conversationId${cur.sql}
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT ${lim + 1}`,
    { conversationId, ...cur.params },
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const titles = await fetchOfferTitles(collectMentionIds(kept.map((r) => r.body)));
  const items = mapMessageRows(kept, titles);
  const last = kept[kept.length - 1];
  const nextCursor =
    hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), last.id) : null;

  // Oznacz jako przeczytane: ustaw właściwą kolumnę zależnie od roli w wątku.
  const column = c.customer_id === me ? 'customer_last_read_at' : 'farmer_last_read_at';
  await pool.execute<ResultSetHeader>(
    `UPDATE conversations SET ${column} = NOW() WHERE id = :id`,
    { id: conversationId },
  );

  return { items, nextCursor };
};
```

- [ ] **Step 2: Weryfikacja typów**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 3: Commit (autor)**

```bash
git add backend/src/query/messages/get_messages.ts
git commit -m "feat(api): historia wiadomości + oznaczenie przeczytania"
```

---

## Task 7: Licznik nieprzeczytanych (`unread_count.ts`)

**Files:**
- Create: `backend/src/query/messages/unread_count.ts`

- [ ] **Step 1: Implementacja**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/**
 * Liczba nieprzeczytanych wiadomości zalogowanego użytkownika (suma po wszystkich
 * wątkach): wiadomości od drugiej strony nowsze niż mój *_last_read_at. Do plakietki w nawigacji.
 */
export const unread_count = async (me: number): Promise<number> => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS n
       FROM messages m
       JOIN conversations c ON c.id = m.conversation_id
      WHERE m.sender_id <> :me
        AND ((c.customer_id = :me AND (c.customer_last_read_at IS NULL OR m.created_at > c.customer_last_read_at))
          OR (c.farmer_id   = :me AND (c.farmer_last_read_at   IS NULL OR m.created_at > c.farmer_last_read_at)))`,
    { me },
  );
  return Number(rows[0]?.n ?? 0);
};
```

- [ ] **Step 2: Weryfikacja typów**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 3: Commit (autor)**

```bash
git add backend/src/query/messages/unread_count.ts
git commit -m "feat(api): licznik nieprzeczytanych wiadomości"
```

---

## Task 8: Oferty do wzmianek `@` (`list_mentionable_offers.ts`)

**Files:**
- Create: `backend/src/query/messages/list_mentionable_offers.ts`

- [ ] **Step 1: Implementacja**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface MentionableOffer {
  id: number;
  title: string;
}

interface ConvRow extends RowDataPacket {
  customer_id: number;
  farmer_id: number;
}
interface OfferRow extends RowDataPacket {
  id: number;
  title: string;
}

/**
 * Aktywne oferty rolnika z danego wątku — do podpowiedzi `@`. Zwraca null, gdy
 * użytkownik nie jest uczestnikiem wątku (trasa → 404). Oferty należą zawsze do
 * `farmer_id` (sprzedawcy), niezależnie od tego, kto pisze.
 */
export const list_mentionable_offers = async (
  conversationId: number,
  me: number,
): Promise<MentionableOffer[] | null> => {
  const [convs] = await pool.execute<ConvRow[]>(
    `SELECT customer_id, farmer_id FROM conversations WHERE id = :id LIMIT 1`,
    { id: conversationId },
  );
  const c = convs[0];
  if (!c || (c.customer_id !== me && c.farmer_id !== me)) return null;

  const [rows] = await pool.execute<OfferRow[]>(
    `SELECT id, title FROM offers
      WHERE seller_id = :farmerId AND status = 'active'
      ORDER BY published_at DESC, id DESC
      LIMIT 50`,
    { farmerId: c.farmer_id },
  );
  return rows.map((r) => ({ id: r.id, title: r.title }));
};
```

- [ ] **Step 2: Weryfikacja typów**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 3: Commit (autor)**

```bash
git add backend/src/query/messages/list_mentionable_offers.ts
git commit -m "feat(api): oferty rolnika do wzmianek @"
```

---

## Task 9: Trasa `messages_api.ts` + montaż

**Files:**
- Create: `backend/src/routes/messages_api.ts`
- Modify: `backend/src/server.ts`

- [ ] **Step 1: Trasa**

Utwórz `backend/src/routes/messages_api.ts`:

```ts
import { Router } from 'express';
import { requireAuth } from '../middleware/require-auth.js';
import { decodeCursor } from '../lib/cursor.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { validationFields } from '../lib/validation.js';
import { sendMessageSchema } from '../config/schemas.js';
import { send_message } from '../query/messages/send_message.js';
import { list_conversations } from '../query/messages/list_conversations.js';
import { get_messages } from '../query/messages/get_messages.js';
import { unread_count } from '../query/messages/unread_count.js';
import { list_mentionable_offers } from '../query/messages/list_mentionable_offers.js';

/** Trasy wiadomości. Wszystko wymaga logowania (per-trasa requireAuth). */
export const messagesApi = Router();

/** POST /api/messages — wyślij (z oferty: {offerId,body}; z panelu: {conversationId,body}). */
messagesApi.post('/', requireAuth, async (req, res) => {
  try {
    const result = sendMessageSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }
    const envelope = await send_message(result.data, {
      senderId: req.user!.id,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(envelope.error ? 400 : 201).json(envelope);
  } catch (error) {
    logger.error('Błąd POST /messages', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/messages/unread-count — licznik do plakietki. */
messagesApi.get('/unread-count', requireAuth, async (req, res) => {
  try {
    res.json(ok('', { count: await unread_count(req.user!.id) }));
  } catch (error) {
    logger.error('Błąd GET /messages/unread-count', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/messages/conversations — moja lista czatów. */
messagesApi.get('/conversations', requireAuth, async (req, res) => {
  try {
    res.json(ok('', await list_conversations(req.user!.id)));
  } catch (error) {
    logger.error('Błąd GET /messages/conversations', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/messages/conversations/:id/messages — historia + oznaczenie przeczytania. */
messagesApi.get('/conversations/:id/messages', requireAuth, async (req, res) => {
  try {
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const limit = Number(req.query.limit) || 30;
    const page = await get_messages(Number(req.params.id), req.user!.id, cursor, limit);
    if (!page) return res.status(404).json(fail('api.messages.conversationNotFound'));
    res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /messages/conversations/:id/messages', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/messages/conversations/:id/offers — aktywne oferty rolnika do `@`. */
messagesApi.get('/conversations/:id/offers', requireAuth, async (req, res) => {
  try {
    const offers = await list_mentionable_offers(Number(req.params.id), req.user!.id);
    if (!offers) return res.status(404).json(fail('api.messages.conversationNotFound'));
    res.json(ok('', offers));
  } catch (error) {
    logger.error('Błąd GET /messages/conversations/:id/offers', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 2: Montaż w server.ts**

W `backend/src/server.ts` dodaj import obok pozostałych tras:

```ts
import { messagesApi } from './routes/messages_api.js';
```

I montaż **przed** `app.use('/api', offersApi);` (razem z innymi konkretnymi prefiksami):

```ts
app.use('/api/messages', messagesApi);
```

- [ ] **Step 3: Weryfikacja typów + start**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.
Run (ręcznie, jeśli backend dev działa): `curl -s http://localhost:4000/api/messages/unread-count`
Expected: 401 (brak tokenu) — czyli trasa istnieje i `requireAuth` działa.

- [ ] **Step 4: Commit (autor)**

```bash
git add backend/src/routes/messages_api.ts backend/src/server.ts
git commit -m "feat(api): trasa wiadomości + montaż"
```

---

## Task 10: Typy i klient API frontu

**Files:**
- Modify: `frontend/src/types/models.ts`
- Create: `frontend/src/api/messages.ts`

- [ ] **Step 1: Typy**

W `frontend/src/types/models.ts` (sekcja po rezerwacjach) dopisz:

```ts
// ---------------------------------------------------------------------------
//  WIADOMOŚCI (czaty klient ↔ rolnik)
// ---------------------------------------------------------------------------

/** Wzmianka oferty rozwiązana z tokenu [[offer:ID]] (title=null gdy oferta zniknęła). */
export interface OfferMention {
  id: number;
  title: string | null;
}

/** Pojedyncza wiadomość w czacie. `mentions` = oferty wspomniane w `body`. */
export interface Message {
  id: number;
  conversationId: number;
  senderId: number;
  body: string;
  createdAt: string;
  mentions: OfferMention[];
}

/** Podsumowanie czatu na liście. */
export interface ConversationSummary {
  id: number;
  otherId: number;
  otherDisplayName: string;
  otherFarmName: string | null;
  otherAvatarUrl: string | null;
  otherRole: UserRole;
  lastBody: string | null;
  lastSenderId: number | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

/** Oferta do podpowiedzi `@`. */
export interface MentionableOffer {
  id: number;
  title: string;
}
```

- [ ] **Step 2: Klient API**

Utwórz `frontend/src/api/messages.ts`:

```ts
import { apiGet, apiPost, pageQuery } from './client';
import type { ConversationSummary, MentionableOffer, Message, Page } from '../types/models';

/** Wyślij wiadomość ze strony oferty (znajdzie/utworzy wątek, doklei link do oferty). */
export const sendMessageFromOffer = (offerId: number, body: string) =>
  apiPost<{ conversationId: number; messageId: number }>('/api/messages', { offerId, body });

/** Wyślij wiadomość w istniejącym wątku (panel). */
export const sendMessageToConversation = (conversationId: number, body: string) =>
  apiPost<{ conversationId: number; messageId: number }>('/api/messages', { conversationId, body });

/** Moja lista czatów (nieprzeczytane na górze). */
export const listConversations = () =>
  apiGet<ConversationSummary[]>('/api/messages/conversations');

/** Historia wiadomości w wątku (paginacja kursorowa, najnowsze pierwsze). */
export const listMessages = (conversationId: number, cursor?: string, limit?: number) =>
  apiGet<Page<Message>>(`/api/messages/conversations/${conversationId}/messages${pageQuery(cursor, limit)}`);

/** Aktywne oferty rolnika z wątku — do `@`. */
export const listMentionableOffers = (conversationId: number) =>
  apiGet<MentionableOffer[]>(`/api/messages/conversations/${conversationId}/offers`);

/** Liczba nieprzeczytanych (plakietka w nawigacji). */
export const getUnreadCount = () =>
  apiGet<{ count: number }>('/api/messages/unread-count');
```

- [ ] **Step 3: Weryfikacja typów**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów.

- [ ] **Step 4: Commit (autor)**

```bash
git add frontend/src/types/models.ts frontend/src/api/messages.ts
git commit -m "feat(front): typy i klient API wiadomości"
```

---

## Task 11: Tłumaczenia (`messages.*`, `auth.required.*`, klucze API)

**Files:**
- Modify: `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: Dodać klucz główny `messages`**

W `frontend/src/core/locale/locale.ts` dodaj na najwyższym poziomie słownika (obok `offers`, `browse`, `offer`) nowy klucz:

```ts
  messages: {
    nav: 'Wiadomości',
    list: {
      title: 'Wiadomości',
      empty: 'Nie masz jeszcze żadnych rozmów.',
      withFarmer: 'Czat z rolnikiem {{name}}',
      withCustomer: 'Czat z klientem {{name}}',
      you: 'Ty: ',
      noMessages: 'Brak wiadomości',
      unreadBadge: '{{count}} nowych',
    },
    thread: {
      back: 'Wróć do listy',
      placeholder: 'Napisz wiadomość…',
      send: 'Wyślij',
      empty: 'To początek Waszej rozmowy.',
      loadOlder: 'Pokaż starsze',
    },
    mention: {
      unavailable: 'oferta niedostępna',
      hint: 'Wpisz @, aby wskazać ofertę',
    },
    compose: {
      title: 'Do: {{name}}',
      placeholder: 'Treść wiadomości…',
      send: 'Wyślij',
      cancel: 'Zamknij',
      sent: 'Wiadomość wysłana.',
    },
  },
  authRequired: {
    title: 'Nie jesteś zalogowany',
    body: 'Aby skorzystać z tej funkcji, zaloguj się lub załóż konto.',
    login: 'Zaloguj',
    register: 'Załóż konto',
    cancel: 'Anuluj',
  },
```

- [ ] **Step 2: Dodać klucze API (w istniejącym bloku `api`)**

W obrębie istniejącego klucza `api` dodaj podgałęzie (jeśli `api.validation` istnieje, dołóż `message`; dopisz `api.messages`):

```ts
    // wewnątrz api.validation:
    message: {
      required: 'Treść wiadomości nie może być pusta.',
      max: 'Wiadomość może mieć maksymalnie 2000 znaków.',
      targetRequired: 'Brak adresata wiadomości.',
    },
    // wewnątrz api (obok reservations):
    messages: {
      sent: 'Wiadomość wysłana.',
      offerUnavailable: 'Ta oferta jest niedostępna.',
      ownOffer: 'Nie możesz napisać wiadomości do samego siebie.',
      conversationNotFound: 'Nie znaleziono rozmowy.',
    },
```

> Dokładne miejsce wstawienia zależy od istniejącej struktury `api.*` w pliku — dopasuj do sąsiednich wpisów (`api.reservations`, `api.validation.reservation`).

- [ ] **Step 3: Weryfikacja**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów.

- [ ] **Step 4: Commit (autor)**

```bash
git add frontend/src/core/locale/locale.ts
git commit -m "feat(i18n): teksty modułu wiadomości + modal logowania"
```

---

## Task 12: Wspólny modal logowania + `useAuthGate`

**Files:**
- Create: `frontend/src/components/AuthRequiredModal/AuthRequiredModal.tsx`
- Create: `frontend/src/hooks/useAuthGate.ts`
- Test: `frontend/src/hooks/__test/useAuthGate.test.ts`

- [ ] **Step 1: Test (failing)**

Utwórz `frontend/src/hooks/__test/useAuthGate.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';

// Mockujemy useAuth zanim zaimportujemy hook.
const authState = { status: 'anonymous' as 'anonymous' | 'authenticated' };
vi.mock('../../core/auth/auth', () => ({ useAuth: () => authState }));

import { useAuthGate } from '../useAuthGate';

describe('useAuthGate', () => {
  it('anonim: nie wykonuje akcji, otwiera modal', () => {
    authState.status = 'anonymous';
    const action = vi.fn();
    const { result } = renderHook(() => useAuthGate());
    act(() => result.current.requireAuth(action));
    expect(action).not.toHaveBeenCalled();
    expect(result.current.opened).toBe(true);
  });

  it('zalogowany: wykonuje akcję, nie otwiera modala', () => {
    authState.status = 'authenticated';
    const action = vi.fn();
    const { result } = renderHook(() => useAuthGate());
    act(() => result.current.requireAuth(action));
    expect(action).toHaveBeenCalledTimes(1);
    expect(result.current.opened).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `cd frontend && npx vitest run src/hooks/__test/useAuthGate.test.ts`
Expected: FAIL — `useAuthGate` nie istnieje.

- [ ] **Step 3: Hook**

Utwórz `frontend/src/hooks/useAuthGate.ts`:

```ts
import { useCallback, useState } from 'react';
import { useAuth } from '../core/auth/auth';

/**
 * Bramka logowania. `requireAuth(action)`: gdy zalogowany — wykonuje akcję; gdy nie —
 * otwiera wspólny modal „Nie jesteś zalogowany". Widok modala renderuje `AuthRequiredModal`,
 * sterowany `opened`/`close`.
 */
export const useAuthGate = () => {
  const { status } = useAuth();
  const [opened, setOpened] = useState(false);

  const requireAuth = useCallback(
    (action: () => void) => {
      if (status === 'authenticated') action();
      else setOpened(true);
    },
    [status],
  );

  const close = useCallback(() => setOpened(false), []);
  return { opened, requireAuth, close };
};
```

- [ ] **Step 4: Komponent modala**

Utwórz `frontend/src/components/AuthRequiredModal/AuthRequiredModal.tsx`:

```tsx
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button, Group, Modal, Stack, Text } from '@mantine/core';
import { LogIn, UserPlus } from 'lucide-react';

/** Wspólny modal dla akcji wymagających logowania (rezerwacja, wiadomość). */
export const AuthRequiredModal = ({ opened, onClose }: { opened: boolean; onClose: () => void }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Modal opened={opened} onClose={onClose} title={t('authRequired.title')} centered radius="lg" size="sm">
      <Stack gap="lg">
        <Text c="dimmed" fz="sm">
          {t('authRequired.body')}
        </Text>
        <Stack gap="sm">
          <Button
            color="forest.8"
            radius="xl"
            leftSection={<LogIn size={16} />}
            onClick={() => navigate('/logowanie')}
          >
            {t('authRequired.login')}
          </Button>
          <Button
            variant="light"
            color="forest"
            radius="xl"
            leftSection={<UserPlus size={16} />}
            onClick={() => navigate('/rejestracja')}
          >
            {t('authRequired.register')}
          </Button>
        </Stack>
        <Group justify="flex-end">
          <Button variant="subtle" color="gray" radius="xl" onClick={onClose}>
            {t('authRequired.cancel')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
};
```

- [ ] **Step 5: Uruchom test — ma przejść**

Run: `cd frontend && npx vitest run src/hooks/__test/useAuthGate.test.ts`
Expected: PASS (2 testy).

- [ ] **Step 6: Commit (autor)**

```bash
git add frontend/src/hooks/useAuthGate.ts frontend/src/hooks/__test/useAuthGate.test.ts frontend/src/components/AuthRequiredModal/AuthRequiredModal.tsx
git commit -m "feat(front): wspólny modal logowania + useAuthGate"
```

---

## Task 13: Podpięcie modala pod rezerwację

**Files:**
- Modify: `frontend/src/pages/Offers/useReserve.ts`
- Modify: `frontend/src/pages/Offers/OfferPage.tsx`

- [ ] **Step 1: useReserve — zamień redirect na bramkę**

W `frontend/src/pages/Offers/useReserve.ts`:
1. Dodaj import: `import { useAuthGate } from '../../hooks/useAuthGate';`
2. W ciele hooka dodaj: `const gate = useAuthGate();`
3. Zamień blok w `open` (linie ~44–48):

```ts
  const open = useCallback(
    (target: PublicOffer) => {
      gate.requireAuth(() => {
        // Domyślnie zaznaczamy „skrzynkę", jeśli dostępna; w innym razie samozbiór.
        setCrateEnabled(target.pickupCrate);
        setSelfEnabled(target.pickupSelfHarvest && !target.pickupCrate);
        setCrateQty(1);
        setSelfQty(1);
        setOffer(target);
      });
    },
    [gate],
  );
```

4. Usuń niepotrzebne już importy/zmienne, jeśli przestały być używane (`useNavigate`, `notifications` tylko jeśli nigdzie indziej w pliku nie są wykorzystywane — `submit` używa `notifications`, więc ZOSTAJE; `useNavigate`/`navigate` można usunąć, jeśli nieużywane).
5. W zwracanym obiekcie dodaj `authGate: gate`:

```ts
  return {
    offer,
    methods,
    crate: { ... },
    self: { ... },
    canSubmit,
    submitting,
    open,
    close,
    submit,
    authGate: gate,
  };
```

- [ ] **Step 2: OfferPage — renderuj modal**

W `frontend/src/pages/Offers/OfferPage.tsx`:
1. Import: `import { AuthRequiredModal } from '../../components/AuthRequiredModal/AuthRequiredModal';`
2. Przed zamykającym `</>` dodaj:

```tsx
      <AuthRequiredModal opened={reserve.authGate.opened} onClose={reserve.authGate.close} />
```

- [ ] **Step 3: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Offers/useReserve.ts src/pages/Offers/OfferPage.tsx`
Expected: brak błędów (ESLint nie zgłasza nieużywanych importów).

- [ ] **Step 4: Commit (autor)**

```bash
git add frontend/src/pages/Offers/useReserve.ts frontend/src/pages/Offers/OfferPage.tsx
git commit -m "feat(front): modal logowania zamiast przekierowania przy rezerwacji"
```

---

## Task 14: Wiadomość ze strony oferty (modal + ożywienie przycisku)

**Files:**
- Create: `frontend/src/pages/Offers/useStartMessage.ts`
- Create: `frontend/src/pages/Offers/MessageModal.tsx`
- Modify: `frontend/src/pages/Offers/detail/SellerCard.tsx`
- Modify: `frontend/src/pages/Offers/OfferPage.tsx`

- [ ] **Step 1: Hook**

Utwórz `frontend/src/pages/Offers/useStartMessage.ts`:

```ts
import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { sendMessageFromOffer } from '../../api/messages';
import { ApiError } from '../../api/client';
import { useAuthGate } from '../../hooks/useAuthGate';

/**
 * Logika „Napisz wiadomość" ze strony oferty. Anonim → wspólny modal logowania.
 * Zalogowany → modal pisania; po wysłaniu znajdujemy/tworzymy wątek (backend) i
 * doklejamy link do oferty automatycznie.
 */
export const useStartMessage = (offerId: number) => {
  const { t } = useTranslation();
  const gate = useAuthGate();
  const [opened, setOpened] = useState(false);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const open = useCallback(() => gate.requireAuth(() => setOpened(true)), [gate]);
  const close = useCallback(() => {
    setOpened(false);
    setBody('');
  }, []);

  const canSubmit = body.trim().length > 0;

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const env = await sendMessageFromOffer(offerId, body.trim());
      notifications.show({ color: 'green', message: t(env.message as never) });
      close();
    } catch (e) {
      notifications.show({
        color: 'red',
        message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
      });
    } finally {
      setSubmitting(false);
    }
  }, [canSubmit, offerId, body, t, close]);

  return { opened, body, setBody, submitting, canSubmit, open, close, submit, authGate: gate };
};
```

- [ ] **Step 2: Modal pisania**

Utwórz `frontend/src/pages/Offers/MessageModal.tsx`:

```tsx
import { useTranslation } from 'react-i18next';
import { Button, Group, Modal, Stack, Textarea } from '@mantine/core';
import { forestModalHeaderStyles } from './forestModalStyles';

/** Modal „Napisz wiadomość" ze strony oferty. Link do oferty doklejany automatycznie po stronie API. */
export const MessageModal = ({
  opened,
  recipientName,
  body,
  setBody,
  submitting,
  canSubmit,
  onClose,
  onSubmit,
}: {
  opened: boolean;
  recipientName: string;
  body: string;
  setBody: (v: string) => void;
  submitting: boolean;
  canSubmit: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) => {
  const { t } = useTranslation();

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t('messages.compose.title', { name: recipientName })}
      centered
      radius="lg"
      size="md"
      styles={forestModalHeaderStyles}
    >
      <Stack gap="md">
        <Textarea
          autosize
          minRows={4}
          maxRows={10}
          maxLength={2000}
          placeholder={t('messages.compose.placeholder')}
          value={body}
          onChange={(e) => setBody(e.currentTarget.value)}
        />
        <Group justify="flex-end">
          <Button variant="default" radius="xl" disabled={submitting} onClick={onClose}>
            {t('messages.compose.cancel')}
          </Button>
          <Button color="forest.8" radius="xl" loading={submitting} disabled={!canSubmit} onClick={onSubmit}>
            {t('messages.compose.send')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
};
```

- [ ] **Step 3: SellerCard — ożywić przycisk**

W `frontend/src/pages/Offers/detail/SellerCard.tsx`:
1. Dodaj prop `onMessage: () => void` do sygnatury komponentu (obok `onViewProfile`).
2. Usuń `Tooltip` wokół przycisku i atrybuty `disabled`/`data-disabled`; podepnij `onClick`:

```tsx
        <Stack gap="xs">
          <Button
            onClick={onMessage}
            styles={{ root: { backgroundColor: 'var(--mantine-color-honey-6)', color: '#21402C' } }}
          >
            {t('offer.seller.message')}
          </Button>
          <Button
            variant="outline"
            color="#FBF8F0"
            onClick={onViewProfile}
            styles={{ root: { borderColor: 'rgba(251,248,240,0.3)' } }}
          >
            {t('offer.seller.viewProfile')}
          </Button>
        </Stack>
```

3. Usuń nieużywany import `Tooltip` z `@mantine/core`, jeśli nie jest już używany.

- [ ] **Step 4: OfferPage — podpiąć**

W `frontend/src/pages/Offers/OfferPage.tsx`:
1. Importy:

```tsx
import { MessageModal } from './MessageModal';
import { useStartMessage } from './useStartMessage';
```

2. Wewnątrz komponentu (po `const reserve = useReserve();`), uwaga: hook potrzebuje `offer.id`, więc wywołaj go warunkowo bezpiecznie — przenieś wywołanie poniżej guardów albo użyj `offer?.id ?? 0`. Najprościej: po sprawdzeniu `notFound`/`loading` mamy `offer`. Hooków nie wolno wołać warunkowo, więc:

```tsx
  const message = useStartMessage(offer?.id ?? 0);
```

(umieść tę linię obok pozostałych hooków, przed wczesnymi `return`).

3. Zmień render SellerCard:

```tsx
        <SellerCard
          seller={offer.seller}
          onViewProfile={() => setProfileOpen(true)}
          onMessage={message.open}
        />
```

4. Przed `</>` dodaj modale:

```tsx
      <MessageModal
        opened={message.opened}
        recipientName={offer.seller.farmName ?? offer.seller.displayName}
        body={message.body}
        setBody={message.setBody}
        submitting={message.submitting}
        canSubmit={message.canSubmit}
        onClose={message.close}
        onSubmit={() => void message.submit()}
      />
      <AuthRequiredModal opened={message.authGate.opened} onClose={message.authGate.close} />
```

> Uwaga: na stronie są teraz dwie instancje `AuthRequiredModal` (rezerwacja + wiadomość). To OK — naraz otwarta jest najwyżej jedna. Alternatywnie można współdzielić jedną bramkę; zostawiamy dwie dla prostoty.

- [ ] **Step 5: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Offers`
Expected: brak błędów.

- [ ] **Step 6: Commit (autor)**

```bash
git add frontend/src/pages/Offers/useStartMessage.ts frontend/src/pages/Offers/MessageModal.tsx frontend/src/pages/Offers/detail/SellerCard.tsx frontend/src/pages/Offers/OfferPage.tsx
git commit -m "feat(front): napisz wiadomość ze strony oferty"
```

---

## Task 15: Licznik nieprzeczytanych + pozycja w nawigacji

**Files:**
- Create: `frontend/src/hooks/useUnreadCount.ts`
- Modify: `frontend/src/pages/Account/nav.ts`
- Modify: `frontend/src/pages/Account/AccountNav.tsx`

- [ ] **Step 1: Hook licznika (polling 30 s)**

Utwórz `frontend/src/hooks/useUnreadCount.ts`:

```ts
import { useEffect, useState } from 'react';
import { getUnreadCount } from '../api/messages';

/** Liczba nieprzeczytanych wiadomości; odświeżana co 30 s. Cisza przy błędach (plakietka to dodatek). */
export const useUnreadCount = (): number => {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const { count: n } = await getUnreadCount();
        if (!cancelled) setCount(n);
      } catch {
        /* plakietka jest opcjonalna — błąd ignorujemy */
      }
    };
    void tick();
    const id = setInterval(() => void tick(), 30_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return count;
};
```

- [ ] **Step 2: Pozycja w nav.ts**

W `frontend/src/pages/Account/nav.ts`:
1. Dodaj import ikony: `MessageCircle` z `lucide-react`.
2. W `ALL_NAV_ITEMS` dodaj pozycję po `rezerwacje` (dla obu ról — NIE dodawaj do `FARMER_ONLY_PATHS`):

```ts
  { to: '/konto/wiadomosci', labelKey: 'messages.nav', icon: MessageCircle },
```

- [ ] **Step 3: Plakietka w AccountNav**

W `frontend/src/pages/Account/AccountNav.tsx`:
1. Importy:

```tsx
import { Badge } from '@mantine/core';
import { useUnreadCount } from '../../hooks/useUnreadCount';
```

2. W ciele komponentu: `const unread = useUnreadCount();`
3. W mapowaniu pozycji dorzuć `rightSection` dla pozycji wiadomości:

```tsx
            <NavLink
              key={item.to}
              component={RouterNavLink}
              to={item.to}
              end={item.end}
              label={t(item.labelKey as never)}
              leftSection={<Icon size={18} />}
              rightSection={
                item.to === '/konto/wiadomosci' && unread > 0 ? (
                  <Badge size="sm" circle color="tomato">
                    {unread}
                  </Badge>
                ) : undefined
              }
              active={isAccountNavActive(pathname, item)}
              onClick={onNavigate}
              color="tomato"
              variant="light"
              style={{ borderRadius: 10 }}
            />
```

- [ ] **Step 4: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Account/nav.ts src/pages/Account/AccountNav.tsx src/hooks/useUnreadCount.ts`
Expected: brak błędów.

- [ ] **Step 5: Commit (autor)**

```bash
git add frontend/src/hooks/useUnreadCount.ts frontend/src/pages/Account/nav.ts frontend/src/pages/Account/AccountNav.tsx
git commit -m "feat(front): pozycja Wiadomości w nawigacji + plakietka nieprzeczytanych"
```

---

## Task 16: Parser wzmianek ofert (front)

**Files:**
- Create: `frontend/src/core/format/mentions.tsx`
- Test: `frontend/src/core/format/__test/mentions.test.tsx`

- [ ] **Step 1: Test (failing)**

Utwórz `frontend/src/core/format/__test/mentions.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { splitMentions } from '../mentions';

describe('splitMentions', () => {
  it('rozbija treść na tekst i wzmianki', () => {
    const parts = splitMentions('Cześć [[offer:5]] jest super');
    expect(parts).toEqual([
      { type: 'text', value: 'Cześć ' },
      { type: 'mention', id: 5 },
      { type: 'text', value: ' jest super' },
    ]);
  });

  it('treść bez wzmianek = jeden segment tekstu', () => {
    expect(splitMentions('zwykły tekst')).toEqual([{ type: 'text', value: 'zwykły tekst' }]);
  });

  it('wzmianka na początku', () => {
    expect(splitMentions('[[offer:9]]\nhej')).toEqual([
      { type: 'mention', id: 9 },
      { type: 'text', value: '\nhej' },
    ]);
  });
});
```

- [ ] **Step 2: Uruchom — ma paść**

Run: `cd frontend && npx vitest run src/core/format/__test/mentions.test.tsx`
Expected: FAIL — `splitMentions` nie istnieje.

- [ ] **Step 3: Implementacja**

Utwórz `frontend/src/core/format/mentions.tsx`:

```tsx
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Anchor } from '@mantine/core';
import type { OfferMention } from '../../types/models';

export type MentionSegment =
  | { type: 'text'; value: string }
  | { type: 'mention'; id: number };

const MENTION_RE = /\[\[offer:(\d+)\]\]/g;

/** Rozbija treść wiadomości na segmenty tekstu i wzmianek ofert (token [[offer:ID]]). */
export const splitMentions = (body: string): MentionSegment[] => {
  const segments: MentionSegment[] = [];
  let lastIndex = 0;
  for (const m of body.matchAll(MENTION_RE)) {
    const start = m.index ?? 0;
    if (start > lastIndex) segments.push({ type: 'text', value: body.slice(lastIndex, start) });
    segments.push({ type: 'mention', id: Number(m[1]) });
    lastIndex = start + m[0].length;
  }
  if (lastIndex < body.length) segments.push({ type: 'text', value: body.slice(lastIndex) });
  return segments;
};

/**
 * Renderuje treść wiadomości: tekst + wzmianki ofert jako linki (tytuł z `mentions`,
 * fallback „oferta niedostępna" gdy oferta zniknęła). `unavailableLabel` z i18n.
 */
export const renderMessageBody = (
  body: string,
  mentions: OfferMention[],
  unavailableLabel: string,
): ReactNode => {
  const titleById = new Map(mentions.map((m) => [m.id, m.title]));
  return splitMentions(body).map((seg, i) => {
    if (seg.type === 'text') return <Fragment key={i}>{seg.value}</Fragment>;
    const title = titleById.get(seg.id) ?? null;
    if (!title) return <Fragment key={i}>[{unavailableLabel}]</Fragment>;
    return (
      <Anchor key={i} component={Link} to={`/oferta/${seg.id}`} fw={600}>
        {title}
      </Anchor>
    );
  });
};
```

- [ ] **Step 4: Uruchom test — ma przejść**

Run: `cd frontend && npx vitest run src/core/format/__test/mentions.test.tsx`
Expected: PASS (3 testy).

- [ ] **Step 5: Commit (autor)**

```bash
git add frontend/src/core/format/mentions.tsx frontend/src/core/format/__test/mentions.test.tsx
git commit -m "feat(front): parser i render wzmianek ofert w wiadomościach"
```

---

## Task 17: Lista czatów w panelu (`MessagesPage` + `useConversations`)

**Files:**
- Create: `frontend/src/pages/Account/messages/useConversations.ts`
- Create: `frontend/src/pages/Account/messages/ConversationListItem.tsx`
- Create: `frontend/src/pages/Account/messages/MessagesPage.tsx`
- Create: `frontend/src/pages/Account/messages/Messages.module.css`

- [ ] **Step 1: Hook listy**

Utwórz `frontend/src/pages/Account/messages/useConversations.ts`:

```ts
import { useCallback, useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { listConversations } from '../../../api/messages';
import { ApiError } from '../../../api/client';
import type { ConversationSummary } from '../../../types/models';

/** Pobiera i odświeża listę czatów. Backend sortuje (nieprzeczytane → po dacie). */
export const useConversations = () => {
  const { t } = useTranslation();
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    try {
      setItems(await listConversations());
      setError(false);
    } catch (e) {
      setError(true);
      notifications.show({
        color: 'red',
        message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
      });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { items, loading, error, reload };
};
```

- [ ] **Step 2: Styl listy**

Utwórz `frontend/src/pages/Account/messages/Messages.module.css`:

```css
.item {
  display: flex;
  gap: 14px;
  align-items: center;
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px solid var(--mantine-color-gray-2);
  background: #fff;
  cursor: pointer;
  text-decoration: none;
  color: inherit;
  transition: background 0.15s ease;
}
.item:hover {
  background: var(--mantine-color-gray-0);
}
.itemUnread {
  background: var(--mantine-color-honey-0, #fdf6e3);
  border-color: var(--mantine-color-honey-3, #f0d68a);
}
.itemBody {
  flex: 1;
  min-width: 0;
}
.preview {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* Widok rozmowy */
.thread {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.messages {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
}
.bubble {
  max-width: 75%;
  padding: 8px 12px;
  border-radius: 14px;
  word-break: break-word;
  white-space: pre-wrap;
}
.bubbleMine {
  align-self: flex-end;
  background: var(--mantine-color-forest-6);
  color: #fff;
  border-bottom-right-radius: 4px;
}
.bubbleTheirs {
  align-self: flex-start;
  background: var(--mantine-color-gray-1);
  color: var(--mantine-color-dark-7);
  border-bottom-left-radius: 4px;
}
.bubbleTime {
  font-size: 0.7rem;
  opacity: 0.7;
  margin-top: 2px;
}
```

> Warstwę wizualną dopieści skill `frontend-design` (Task 21). Powyższe to działający, neutralny start.

- [ ] **Step 3: Pozycja listy**

Utwórz `frontend/src/pages/Account/messages/ConversationListItem.tsx`:

```tsx
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Avatar, Badge, Group, Text } from '@mantine/core';
import { assetUrl, thumbUrlOf } from '../../../api/uploads';
import { formatDateTime } from '../../../core/format/datetime';
import type { ConversationSummary } from '../../../types/models';
import classes from './Messages.module.css';

/** Boks pojedynczego czatu na liście. Nieprzeczytane — wyróżnione tłem + plakietką. */
export const ConversationListItem = ({
  conv,
  meId,
}: {
  conv: ConversationSummary;
  meId: number;
}) => {
  const { t } = useTranslation();
  const name = conv.otherFarmName ?? conv.otherDisplayName;
  const title =
    conv.otherRole === 'farmer'
      ? t('messages.list.withFarmer', { name })
      : t('messages.list.withCustomer', { name });

  const previewPrefix = conv.lastSenderId === meId ? t('messages.list.you') : '';
  const preview = conv.lastBody
    ? `${previewPrefix}${conv.lastBody.replace(/\[\[offer:\d+\]\]/g, '🔗').trim()}`
    : t('messages.list.noMessages');

  return (
    <Link
      to={`/konto/wiadomosci/${conv.id}`}
      className={`${classes.item} ${conv.unreadCount > 0 ? classes.itemUnread : ''}`}
    >
      <Avatar src={conv.otherAvatarUrl ? assetUrl(thumbUrlOf(conv.otherAvatarUrl)) : null} radius="xl">
        🧑‍🌾
      </Avatar>
      <div className={classes.itemBody}>
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Text fw={conv.unreadCount > 0 ? 700 : 600} truncate>
            {title}
          </Text>
          {conv.lastMessageAt && (
            <Text fz="xs" c="dimmed">
              {formatDateTime(conv.lastMessageAt)}
            </Text>
          )}
        </Group>
        <Group justify="space-between" wrap="nowrap" gap="xs">
          <Text fz="sm" c="dimmed" className={classes.preview}>
            {preview}
          </Text>
          {conv.unreadCount > 0 && (
            <Badge size="sm" circle color="tomato">
              {conv.unreadCount}
            </Badge>
          )}
        </Group>
      </div>
    </Link>
  );
};
```

- [ ] **Step 4: Strona listy**

Utwórz `frontend/src/pages/Account/messages/MessagesPage.tsx`:

```tsx
import { useTranslation } from 'react-i18next';
import { Center, Loader, Stack, Text, Title } from '@mantine/core';
import { useAuth } from '../../../core/auth/auth';
import { useConversations } from './useConversations';
import { ConversationListItem } from './ConversationListItem';

/** Lista czatów (panel). Nieprzeczytane na górze — sort robi backend. */
export const MessagesPage = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { items, loading } = useConversations();

  if (loading) {
    return (
      <Center py="xl">
        <Loader color="forest" />
      </Center>
    );
  }

  return (
    <Stack gap="md">
      <Title order={2} ff="'Fraunces', Georgia, serif">
        {t('messages.list.title')}
      </Title>
      {items.length === 0 ? (
        <Text c="dimmed">{t('messages.list.empty')}</Text>
      ) : (
        <Stack gap="sm">
          {items.map((conv) => (
            <ConversationListItem key={conv.id} conv={conv} meId={user?.id ?? 0} />
          ))}
        </Stack>
      )}
    </Stack>
  );
};
```

- [ ] **Step 5: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Account/messages`
Expected: brak błędów.

- [ ] **Step 6: Commit (autor)**

```bash
git add frontend/src/pages/Account/messages
git commit -m "feat(front): lista czatów w panelu"
```

---

## Task 18: Widok rozmowy — hook, bąbelki, render

**Files:**
- Create: `frontend/src/pages/Account/messages/useConversation.ts`
- Create: `frontend/src/pages/Account/messages/MessageBubble.tsx`
- Create: `frontend/src/pages/Account/messages/ConversationView.tsx`

- [ ] **Step 1: Hook rozmowy (z pollingiem 5 s)**

Utwórz `frontend/src/pages/Account/messages/useConversation.ts`:

```ts
import { useCallback, useEffect, useRef, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { listMessages, sendMessageToConversation } from '../../../api/messages';
import { ApiError } from '../../../api/client';
import type { Message, Page } from '../../../types/models';

/** Scala nowe wiadomości po id (bez duplikatów), sortuje rosnąco po czasie. */
const mergeAscending = (prev: Message[], incoming: Message[]): Message[] => {
  const byId = new Map(prev.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id,
  );
};

/**
 * Logika jednej rozmowy. Backend zwraca strony NAJNOWSZE-pierwsze; my trzymamy listę
 * ROSNĄCO (do wyświetlania od góry). `loadOlder` dokłada starsze (kursor). Polling co 5 s
 * pobiera najnowszą stronę i scala nowe wiadomości. Wysyłka dopina wiadomość natychmiast po
 * udanym POST (kolejny tick i tak ją potwierdzi).
 */
export const useConversation = (conversationId: number) => {
  const { t } = useTranslation();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const initialized = useRef(false);

  const applyPage = useCallback((page: Page<Message>) => {
    // Strona przychodzi malejąco; do merge podajemy jak jest (merge sam sortuje).
    setMessages((prev) => mergeAscending(prev, page.items));
  }, []);

  // Pierwsze załadowanie + ustawienie kursora „starszych".
  useEffect(() => {
    let cancelled = false;
    initialized.current = false;
    setMessages([]);
    setLoading(true);
    void (async () => {
      try {
        const page = await listMessages(conversationId, undefined, 30);
        if (cancelled) return;
        setMessages(mergeAscending([], page.items));
        setOlderCursor(page.nextCursor);
        initialized.current = true;
      } catch (e) {
        if (!cancelled) {
          notifications.show({
            color: 'red',
            message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId, t]);

  // Polling najnowszej strony co 5 s.
  useEffect(() => {
    const id = setInterval(() => {
      if (!initialized.current) return;
      void (async () => {
        try {
          applyPage(await listMessages(conversationId, undefined, 30));
        } catch {
          /* cichy retry przy następnym ticku */
        }
      })();
    }, 5_000);
    return () => clearInterval(id);
  }, [conversationId, applyPage]);

  const loadOlder = useCallback(async () => {
    if (!olderCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await listMessages(conversationId, olderCursor, 30);
      applyPage(page);
      setOlderCursor(page.nextCursor);
    } catch (e) {
      notifications.show({
        color: 'red',
        message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
      });
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, olderCursor, loadingOlder, applyPage, t]);

  const send = useCallback(
    async (body: string) => {
      const trimmed = body.trim();
      if (!trimmed) return false;
      setSending(true);
      try {
        await sendMessageToConversation(conversationId, trimmed);
        applyPage(await listMessages(conversationId, undefined, 30));
        return true;
      } catch (e) {
        notifications.show({
          color: 'red',
          message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
        });
        return false;
      } finally {
        setSending(false);
      }
    },
    [conversationId, applyPage, t],
  );

  return { messages, loading, hasOlder: olderCursor !== null, loadingOlder, loadOlder, sending, send };
};
```

- [ ] **Step 2: Bąbelek**

Utwórz `frontend/src/pages/Account/messages/MessageBubble.tsx`:

```tsx
import { useTranslation } from 'react-i18next';
import { Text } from '@mantine/core';
import { formatDateTime } from '../../../core/format/datetime';
import { renderMessageBody } from '../../../core/format/mentions';
import type { Message } from '../../../types/models';
import classes from './Messages.module.css';

/** Jeden bąbelek: moje po prawej (forest), rozmówcy po lewej (szary). */
export const MessageBubble = ({ message, mine }: { message: Message; mine: boolean }) => {
  const { t } = useTranslation();
  return (
    <div className={`${classes.bubble} ${mine ? classes.bubbleMine : classes.bubbleTheirs}`}>
      <div>{renderMessageBody(message.body, message.mentions, t('messages.mention.unavailable'))}</div>
      <Text className={classes.bubbleTime}>{formatDateTime(message.createdAt)}</Text>
    </div>
  );
};
```

- [ ] **Step 3: Widok rozmowy (bez kompozytora — dodamy w Task 19)**

Utwórz `frontend/src/pages/Account/messages/ConversationView.tsx`:

```tsx
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Button, Center, Loader, Stack, Text } from '@mantine/core';
import { useAuth } from '../../../core/auth/auth';
import { useConversation } from './useConversation';
import { MessageBubble } from './MessageBubble';
import { MessageComposer } from './MessageComposer';
import classes from './Messages.module.css';

/** Widok jednej rozmowy: historia (bąbelki) + pole pisania. */
export const ConversationView = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const conversationId = Number(id);
  const { user } = useAuth();
  const conv = useConversation(conversationId);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auto-scroll na dół przy zmianie liczby wiadomości.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [conv.messages.length]);

  return (
    <Stack className={classes.thread} gap={0} h="100%">
      <div className={classes.messages}>
        {conv.loading ? (
          <Center py="xl">
            <Loader color="forest" />
          </Center>
        ) : conv.messages.length === 0 ? (
          <Text c="dimmed" ta="center" py="xl">
            {t('messages.thread.empty')}
          </Text>
        ) : (
          <>
            {conv.hasOlder && (
              <Button
                variant="subtle"
                size="xs"
                loading={conv.loadingOlder}
                onClick={() => void conv.loadOlder()}
              >
                {t('messages.thread.loadOlder')}
              </Button>
            )}
            {conv.messages.map((m) => (
              <MessageBubble key={m.id} message={m} mine={m.senderId === (user?.id ?? 0)} />
            ))}
            <div ref={bottomRef} />
          </>
        )}
      </div>
      <MessageComposer conversationId={conversationId} sending={conv.sending} onSend={conv.send} />
    </Stack>
  );
};
```

- [ ] **Step 4: Tymczasowy stub kompozytora (żeby tsc przeszło przed Task 19)**

Utwórz `frontend/src/pages/Account/messages/MessageComposer.tsx` (pełną wersję z `@` zaimplementujemy w Task 19; na razie działające pole tekstowe):

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Group, Textarea } from '@mantine/core';

/** Pole pisania wiadomości (pełna obsługa @ dochodzi w kolejnym kroku). */
export const MessageComposer = ({
  conversationId: _conversationId,
  sending,
  onSend,
}: {
  conversationId: number;
  sending: boolean;
  onSend: (body: string) => Promise<boolean>;
}) => {
  const { t } = useTranslation();
  const [body, setBody] = useState('');

  const submit = async () => {
    const okSent = await onSend(body);
    if (okSent) setBody('');
  };

  return (
    <Group align="flex-end" gap="sm" p="sm" wrap="nowrap">
      <Textarea
        style={{ flex: 1 }}
        autosize
        minRows={1}
        maxRows={6}
        maxLength={2000}
        placeholder={t('messages.thread.placeholder')}
        value={body}
        onChange={(e) => setBody(e.currentTarget.value)}
      />
      <Button color="forest.8" loading={sending} disabled={!body.trim()} onClick={() => void submit()}>
        {t('messages.thread.send')}
      </Button>
    </Group>
  );
};
```

- [ ] **Step 5: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Account/messages`
Expected: brak błędów.

- [ ] **Step 6: Commit (autor)**

```bash
git add frontend/src/pages/Account/messages
git commit -m "feat(front): widok rozmowy (bąbelki, polling, ładowanie starszych)"
```

---

## Task 19: Kompozytor z podpowiedziami `@` (oferty rolnika)

**Files:**
- Create: `frontend/src/pages/Account/messages/useOfferMentions.ts`
- Modify: `frontend/src/pages/Account/messages/MessageComposer.tsx`

- [ ] **Step 1: Hook ofert do `@`**

Utwórz `frontend/src/pages/Account/messages/useOfferMentions.ts`:

```ts
import { useEffect, useState } from 'react';
import { listMentionableOffers } from '../../../api/messages';
import type { MentionableOffer } from '../../../types/models';

/** Pobiera aktywne oferty rolnika z wątku (raz na wątek). Ciche błędy — `@` to dodatek. */
export const useOfferMentions = (conversationId: number) => {
  const [offers, setOffers] = useState<MentionableOffer[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await listMentionableOffers(conversationId);
        if (!cancelled) setOffers(data);
      } catch {
        /* brak podpowiedzi przy błędzie */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  return offers;
};
```

- [ ] **Step 2: Pełny kompozytor z `@`**

Zastąp zawartość `frontend/src/pages/Account/messages/MessageComposer.tsx`:

```tsx
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Combobox, Group, Textarea, useCombobox } from '@mantine/core';
import { useOfferMentions } from './useOfferMentions';

/**
 * Pole pisania z podpowiedziami `@`. Po wpisaniu „@" filtrujemy oferty rolnika; wybór
 * wstawia token [[offer:ID]] w miejscu „@frazy". Token w wysłanej wiadomości zamienia się
 * na link (parser wzmianek). Wzmianki działają tylko z panelu (tu).
 */
export const MessageComposer = ({
  conversationId,
  sending,
  onSend,
}: {
  conversationId: number;
  sending: boolean;
  onSend: (body: string) => Promise<boolean>;
}) => {
  const { t } = useTranslation();
  const offers = useOfferMentions(conversationId);
  const [body, setBody] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const combobox = useCombobox();

  // Wykrywa aktywne „@fraza" tuż przed kursorem (tylko gdy nie ma spacji po @).
  const activeQuery = useMemo(() => {
    const el = textareaRef.current;
    const caret = el ? el.selectionStart : body.length;
    const before = body.slice(0, caret);
    const match = before.match(/@([^\s@]*)$/);
    return match ? { query: match[1].toLowerCase(), start: caret - match[0].length, caret } : null;
  }, [body]);

  const suggestions = useMemo(() => {
    if (!activeQuery) return [];
    return offers.filter((o) => o.title.toLowerCase().includes(activeQuery.query)).slice(0, 6);
  }, [offers, activeQuery]);

  const insertMention = (offerId: number) => {
    if (!activeQuery) return;
    const next = `${body.slice(0, activeQuery.start)}[[offer:${offerId}]] ${body.slice(activeQuery.caret)}`;
    setBody(next);
    combobox.closeDropdown();
  };

  const onChange = (value: string) => {
    setBody(value);
    // Otwórz listę, gdy jest aktywne @ z dopasowaniami.
    if (value.slice(0, textareaRef.current?.selectionStart ?? value.length).match(/@([^\s@]*)$/)) {
      combobox.openDropdown();
    } else {
      combobox.closeDropdown();
    }
  };

  const submit = async () => {
    const okSent = await onSend(body);
    if (okSent) setBody('');
  };

  return (
    <Group align="flex-end" gap="sm" p="sm" wrap="nowrap">
      <Combobox store={combobox} onOptionSubmit={(val) => insertMention(Number(val))} width={320} position="top-start">
        <Combobox.Target>
          <Textarea
            ref={textareaRef}
            style={{ flex: 1 }}
            autosize
            minRows={1}
            maxRows={6}
            maxLength={2000}
            placeholder={t('messages.thread.placeholder')}
            value={body}
            onChange={(e) => onChange(e.currentTarget.value)}
          />
        </Combobox.Target>
        <Combobox.Dropdown hidden={suggestions.length === 0}>
          <Combobox.Options>
            {suggestions.map((o) => (
              <Combobox.Option key={o.id} value={String(o.id)}>
                {o.title}
              </Combobox.Option>
            ))}
          </Combobox.Options>
        </Combobox.Dropdown>
      </Combobox>
      <Button color="forest.8" loading={sending} disabled={!body.trim()} onClick={() => void submit()}>
        {t('messages.thread.send')}
      </Button>
    </Group>
  );
};
```

- [ ] **Step 3: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Account/messages`
Expected: brak błędów.

> Jeśli `Combobox`/`useCombobox` API różni się w zainstalowanej wersji Mantine, sprawdź dokumentację (context7: „mantine Combobox") i dostosuj — logika (wykrycie `@fraza`, wstawienie tokenu) pozostaje bez zmian.

- [ ] **Step 4: Commit (autor)**

```bash
git add frontend/src/pages/Account/messages/useOfferMentions.ts frontend/src/pages/Account/messages/MessageComposer.tsx
git commit -m "feat(front): podpowiedzi @ z ofertami rolnika w kompozytorze"
```

---

## Task 20: Trasy panelu (`/konto/wiadomosci`, `/konto/wiadomosci/:id`)

**Files:**
- Modify: `frontend/src/core/router.tsx`

- [ ] **Step 1: Dodać trasy dzieci `/konto`**

W `frontend/src/core/router.tsx`:
1. Importy:

```tsx
import { MessagesPage } from '../pages/Account/messages/MessagesPage';
import { ConversationView } from '../pages/Account/messages/ConversationView';
```

2. W `children` trasy `/konto` (po `rezerwacje`) dodaj:

```tsx
      { path: 'wiadomosci', element: <MessagesPage /> },
      { path: 'wiadomosci/:id', element: <ConversationView /> },
```

- [ ] **Step 2: Weryfikacja**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów.

- [ ] **Step 3: Weryfikacja ręczna (autor, w przeglądarce)**

Zaloguj się jako klient testowy, wejdź na ofertę rolnika testowego → „Napisz wiadomość" → wyślij. Następnie `/konto/wiadomosci` → czat widoczny → otwórz → historia + wysyłanie działa. Zaloguj jako rolnik → ten sam czat jako „Czat z klientem …", odpowiedz, sprawdź licznik nieprzeczytanych i `@`.

- [ ] **Step 4: Commit (autor)**

```bash
git add frontend/src/core/router.tsx
git commit -m "feat(front): trasy panelu dla wiadomości"
```

---

## Task 21: Warstwa wizualna (frontend-design) + finalna weryfikacja

**Files:**
- Modify: `frontend/src/pages/Account/messages/*` (CSS/JSX — polish wizualny)

- [ ] **Step 1: Dopracowanie wizualne**

Użyj skilla **frontend-design** do dopracowania wyglądu listy czatów (`ConversationListItem`, `MessagesPage`) i widoku rozmowy (`ConversationView`, `MessageBubble`, `MessageComposer`) oraz `Messages.module.css` — w estetyce editorial/organic projektu (kolory `forest`/`honey`/`tomato`, font `Fraunces` w nagłówkach). Zachowaj: wyróżnienie nieprzeczytanych, bąbelki lewo/prawo, layout dwukolumnowy na desktopie i pełnoekranowy na telefonie (`SimpleGrid`/`Grid` w `MessagesPage` z osadzeniem `ConversationView` na desktopie albo osobne trasy z responsywnym przełączaniem — do decyzji w trakcie polishu; funkcjonalnie obie trasy już działają).

- [ ] **Step 2: Pełna weryfikacja backendu**

Run: `cd backend && npx tsc --noEmit && npx vitest run`
Expected: kompilacja czysta, testy zielone.

- [ ] **Step 3: Pełna weryfikacja frontu**

Run: `cd frontend && npx tsc -b && npx eslint src && npx vite build`
Expected: kompilacja, lint i build czyste.

- [ ] **Step 4: Commit (autor)**

```bash
git add frontend/src/pages/Account/messages
git commit -m "style(front): dopracowanie wizualne modułu wiadomości"
```

---

## Self-review (pokrycie specu)

- ✅ Model danych: Task 1 (conversations + messages, unique para, last_read).
- ✅ Wysyłka z oferty/panelu + token oferty: Task 4.
- ✅ Lista czatów (nieprzeczytane na górze): Task 5, Task 17.
- ✅ Historia + oznaczenie przeczytania + paginacja: Task 6, Task 18.
- ✅ Licznik nieprzeczytanych + plakietka: Task 7, Task 15.
- ✅ Oferty do `@`: Task 8, Task 19.
- ✅ Trasa API + montaż: Task 9.
- ✅ Typy + klient + i18n: Task 10, Task 11.
- ✅ Wspólny modal logowania (rezerwacja + wiadomość): Task 12–14.
- ✅ Render wzmianek (link / „niedostępna"): Task 16, Task 18.
- ✅ Trasy panelu + widok rozmowy (osobna podstrona): Task 18, Task 20.
- ✅ Polling (5 s rozmowa, 30 s licznik): Task 18, Task 15.
- ✅ Warstwa wizualna frontend-design: Task 21.
- ✅ Poza zakresem (maile, edycja, załączniki, WS): nieobecne — zgodnie ze specem.
