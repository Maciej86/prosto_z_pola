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

  it('do rolnika (bez oferty): tworzy wątek bez tokenu oferty', async () => {
    const { farmerId, customerId } = await ctxIds();
    const env = await send_message({ farmerId, body: 'Pytanie ogólne' }, { senderId: customerId, userEmail: null });
    expect(env.error).toBe(false);
    expect(env.data?.conversationId).toBeGreaterThan(0);
    const [[msg]] = (await pool.query(
      `SELECT body FROM messages WHERE id = ?`,
      [env.data!.messageId],
    )) as [{ body: string }[], unknown];
    expect(msg.body).not.toContain('[[offer:');
    expect(msg.body).toContain('Pytanie ogólne');
  });

  it('do samego siebie: odmawia', async () => {
    const { farmerId } = await ctxIds();
    const env = await send_message({ farmerId, body: 'test' }, { senderId: farmerId, userEmail: null });
    expect(env.error).toBe(true);
  });
});
