import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { resolvePackage, sanitizeOrNull, type CreateOfferContext } from './create_offer.js';
import type { UpdateOfferInput } from '../../config/schemas.js';
import { sync_offer_photos } from './sync_offer_photos.js';
import { offer_has_active_reservations } from './offer_has_active_reservations.js';

/**
 * Edytuje ofertę rolnika (tylko własną — WHERE seller_id). Nie zmienia statusu
 * (to robi osobna trasa w ③). Opis sanityzowany, „opakowanie" walidowane jak przy
 * tworzeniu. Brak/cudza oferta → api.offers.notFound.
 */
export const update_offer = async (
  offerId: number,
  input: UpdateOfferInput,
  ctx: CreateOfferContext,
): Promise<ApiEnvelope<{ id: number; photosFailed?: boolean } | null>> => {
  try {
    if (await offer_has_active_reservations(offerId)) {
      return fail('api.offers.lockedByReservations');
    }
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
          WHERE id = :offerId AND seller_id = :sellerId`,
        {
          offerId,
          sellerId: ctx.sellerId,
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

    // `photos` pominięte w body (undefined) = „nie ruszaj zdjęć"; pusta tablica = „usuń wszystkie".
    // Obecny front zawsze wysyła pełną listę, ale guard chroni ewentualnych innych wywołujących API.
    // Błąd sync sygnalizujemy przez photosFailed (jak w create) — nie wywala zapisu oferty.
    let photosFailed = false;
    if (input.photos !== undefined) {
      try {
        await sync_offer_photos(offerId, input.photos, ctx.sellerId);
      } catch (e) {
        photosFailed = true;
        logger.error('sync_offer_photos nieudany po update', { err: e, offerId });
      }
    }

    try {
      await writeAudit({
        userId: ctx.sellerId,
        userEmail: ctx.userEmail,
        action: 'update',
        entityType: 'offer',
        entityId: offerId,
        dataAfter: { id: offerId },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt update_offer nieudany', { err: e, offerId });
    }

    return ok('api.offers.saved', { id: offerId, ...(photosFailed ? { photosFailed: true } : {}) });
  } catch (error) {
    logger.error('Błąd update_offer', { error });
    return fail('api.server.error');
  }
};
