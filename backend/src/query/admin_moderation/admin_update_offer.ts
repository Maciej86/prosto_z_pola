import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { resolvePackage, sanitizeOrNull } from '../offers/create_offer.js';
import type { UpdateOfferInput } from '../../config/schemas.js';

export interface AdminEditCtx {
  adminId: number;
  userEmail: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Edycja oferty przez administrację (BEZ guardu seller_id — admin moderuje cudze treści).
 * UPDATE identyczny jak update_offer, ale WHERE tylko po `id`. Audyt akcji `admin_edit`.
 * Zdjęcia pomijamy świadomie (edycja moderacyjna pól tekstowych/liczbowych wystarcza).
 * Powiadomienie właściciela robi TRASA (Task 8).
 *
 * UWAGA: świadomie NIE sprawdza `offer_has_active_reservations` — admin działa nadrzędnie
 * i może moderować ofertę niezależnie od aktywnych rezerwacji (w odróżnieniu od update_offer rolnika).
 */
export const admin_update_offer = async (
  offerId: number,
  input: UpdateOfferInput,
  ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  try {
    const pkg = await resolvePackage(input.unitId, input.packageUnit, input.packageAmount);
    if (!pkg.ok) return fail(pkg.messageKey);

    const description = sanitizeOrNull(input.description);
    if (description && description.length > 5000) return fail('api.validation.offer.descriptionMax');

    let affected: number;
    try {
      const [result] = await pool.execute<ResultSetHeader>(
        `UPDATE offers SET
            category_id = :categoryId, title = :title, description = :description,
            unit_id = :unitId, package_unit = :packageUnit, package_amount = :packageAmount,
            pickup_crate = :pickupCrate, price_crate = :priceCrate,
            pickup_self_harvest = :pickupSelfHarvest, price_self_harvest = :priceSelfHarvest,
            quantity_available = :quantityAvailable, min_purchase = :minPurchase,
            pesticide_free = :pesticideFree, duration_days = :durationDays,
            expires_at = CASE
              WHEN status = 'active' AND :durationDays IS NOT NULL
                THEN DATE_ADD(COALESCE(published_at, NOW()), INTERVAL :durationDays DAY)
              ELSE expires_at
            END
          WHERE id = :offerId`,
        {
          offerId,
          categoryId: input.categoryId,
          title: input.title,
          description,
          unitId: input.unitId,
          packageUnit: pkg.packageUnit,
          packageAmount: pkg.packageAmount,
          pickupCrate: input.pickupCrate,
          priceCrate: input.priceCrate ?? null,
          pickupSelfHarvest: input.pickupSelfHarvest,
          priceSelfHarvest: input.priceSelfHarvest ?? null,
          quantityAvailable: input.quantityAvailable ?? null,
          minPurchase: input.minPurchase ?? null,
          pesticideFree: input.pesticideFree,
          durationDays: input.durationDays ?? null,
        },
      );
      affected = result.affectedRows;
    } catch (e) {
      if (typeof e === 'object' && e !== null && (e as { code?: string }).code === 'ER_NO_REFERENCED_ROW_2') {
        return fail('api.validation.offer.categoryRequired');
      }
      throw e;
    }

    if (affected === 0) return fail('api.offers.notFound');

    try {
      await writeAudit({
        userId: ctx.adminId,
        userEmail: ctx.userEmail,
        action: 'admin_edit',
        entityType: 'offer',
        entityId: offerId,
        dataAfter: { id: offerId },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt admin_update_offer nieudany', { err: e, offerId });
    }

    return ok('api.offers.saved', { id: offerId });
  } catch (error) {
    logger.error('Błąd admin_update_offer', { error });
    return fail('api.server.error');
  }
};
