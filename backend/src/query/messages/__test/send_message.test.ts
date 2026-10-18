import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { send_message } from '../send_message';
import { pool } from '../../../db/pool';
import { cleanupTestUsers, createTestOffer, createTestUser } from '../../__test/fixtures';

// Własne dane testowe: rolnik z aktywną ofertą i klient (nie zależymy od kont dev).
let farmerId = 0;
let customerId = 0;
let offerId = 0;

beforeAll(async () => {
  farmerId = await createTestUser('farmer', { withLocation: true });
  customerId = await createTestUser('customer');
  offerId = await createTestOffer(farmerId, 'active');
});

afterAll(async () => {
  await cleanupTestUsers([farmerId, customerId]);
});

describe('send_message', () => {
  it('z oferty: tworzy wątek i dokleja token oferty', async () => {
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
    const env = await send_message({ offerId, body: 'test' }, { senderId: farmerId, userEmail: null });
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.messages.ownOffer');
  });

  it('do rolnika (bez oferty): tworzy wątek bez tokenu oferty', async () => {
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
    const env = await send_message({ farmerId, body: 'test' }, { senderId: farmerId, userEmail: null });
    expect(env.error).toBe(true);
  });
});
