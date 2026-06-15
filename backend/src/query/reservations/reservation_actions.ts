import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { notifyReservationConfirmed } from '../../lib/emails/notify.js';

type Status = 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'fulfilled';

interface ActionRow extends RowDataPacket {
  id: number;
  customer_id: number;
  seller_id: number;
  status: Status;
}

export interface ActorContext {
  actorId: number;
  userEmail?: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

const loadByWhere = async (
  where: string,
  params: Record<string, string | number>,
): Promise<ActionRow | null> => {
  const [rows] = await pool.execute<ActionRow[]>(
    `SELECT r.id, r.customer_id, o.seller_id, r.status
       FROM reservations r JOIN offers o ON o.id = r.offer_id
      WHERE ${where} LIMIT 1`,
    params,
  );
  return rows[0] ?? null;
};

/** Zmienia status i zapisuje audyt (best-effort). */
const applyStatus = async (id: number, status: Status, ctx: ActorContext): Promise<void> => {
  await pool.execute(`UPDATE reservations SET status = :status WHERE id = :id`, { status, id });
  try {
    await writeAudit({
      userId: ctx.actorId,
      userEmail: ctx.userEmail ?? null,
      action: 'update',
      entityType: 'reservation',
      entityId: id,
      dataAfter: { status },
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
  } catch (e) {
    logger.error('Audyt zmiany statusu rezerwacji nieudany', { err: e, id, status });
  }
};

/** Rolnik potwierdza oczekującą rezerwację swojej oferty. */
export const confirm_reservation = async (id: number, ctx: ActorContext): Promise<ApiEnvelope<null>> => {
  try {
    const r = await loadByWhere('r.id = :id', { id });
    if (!r) return fail('api.reservations.notFound');
    if (r.seller_id !== ctx.actorId) return fail('api.auth.forbidden');
    if (r.status !== 'pending') return fail('api.reservations.invalidState');
    await applyStatus(id, 'confirmed', ctx);
    // Powiadomienie klienta o potwierdzeniu — fire-and-forget.
    void notifyReservationConfirmed(id).catch((e) =>
      logger.error('notifyReservationConfirmed nieudany', { err: e, id }),
    );
    return ok('api.reservations.confirmed');
  } catch (error) {
    logger.error('Błąd confirm_reservation', { error });
    return fail('api.server.error');
  }
};

/** Rolnik odrzuca oczekującą rezerwację swojej oferty. */
export const reject_reservation = async (id: number, ctx: ActorContext): Promise<ApiEnvelope<null>> => {
  try {
    const r = await loadByWhere('r.id = :id', { id });
    if (!r) return fail('api.reservations.notFound');
    if (r.seller_id !== ctx.actorId) return fail('api.auth.forbidden');
    if (r.status !== 'pending') return fail('api.reservations.invalidState');
    await applyStatus(id, 'rejected', ctx);
    return ok('api.reservations.rejected');
  } catch (error) {
    logger.error('Błąd reject_reservation', { error });
    return fail('api.server.error');
  }
};

/** Klient wycofuje własną rezerwację (dopóki nie została odebrana/odrzucona). */
export const cancel_reservation = async (id: number, ctx: ActorContext): Promise<ApiEnvelope<null>> => {
  try {
    const r = await loadByWhere('r.id = :id', { id });
    if (!r) return fail('api.reservations.notFound');
    if (r.customer_id !== ctx.actorId) return fail('api.auth.forbidden');
    if (r.status !== 'pending' && r.status !== 'confirmed') return fail('api.reservations.invalidState');
    await applyStatus(id, 'cancelled', ctx);
    return ok('api.reservations.cancelled');
  } catch (error) {
    logger.error('Błąd cancel_reservation', { error });
    return fail('api.server.error');
  }
};

/** Rolnik potwierdza ODBIÓR po zeskanowaniu kodu QR (pending/confirmed → fulfilled). */
export const fulfill_reservation = async (code: string, ctx: ActorContext): Promise<ApiEnvelope<null>> => {
  try {
    const r = await loadByWhere('r.code = :code', { code });
    if (!r) return fail('api.reservations.notFound');
    if (r.seller_id !== ctx.actorId) return fail('api.auth.forbidden');
    if (r.status !== 'pending' && r.status !== 'confirmed') return fail('api.reservations.invalidState');
    await applyStatus(r.id, 'fulfilled', ctx);
    return ok('api.reservations.fulfilled');
  } catch (error) {
    logger.error('Błąd fulfill_reservation', { error });
    return fail('api.server.error');
  }
};
