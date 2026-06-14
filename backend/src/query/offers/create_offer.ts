import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { sanitizeDescription } from '../../lib/sanitize-description.js';
import type { CreateOfferInput } from '../../config/schemas.js';
import { sync_offer_photos } from './sync_offer_photos.js';
import { has_location } from '../users/has_location.js';

interface UnitFlagRow extends RowDataPacket {
  is_package: number;
}

/**
 * Walidacja zależna od bazy: jeśli wybrana jednostka to „opakowanie"
 * (`is_package=1`), wymaga `packageUnit` + dodatniego `packageAmount`; w przeciwnym
 * razie wymusza ich brak. Zwraca znormalizowane (packageUnit, packageAmount) lub błąd.
 */
export const resolvePackage = async (
  unitId: number,
  packageUnit: 'kg' | 'piece' | null | undefined,
  packageAmount: number | null | undefined,
): Promise<{ ok: true; packageUnit: 'kg' | 'piece' | null; packageAmount: number | null } | { ok: false; messageKey: string }> => {
  const [rows] = await pool.execute<UnitFlagRow[]>(
    `SELECT is_package FROM units WHERE id = :unitId LIMIT 1`,
    { unitId },
  );
  const unit = rows[0];
  if (!unit) return { ok: false, messageKey: 'api.validation.offer.unitRequired' };
  if (unit.is_package === 1) {
    if (!packageUnit || packageAmount == null || packageAmount <= 0) {
      return { ok: false, messageKey: 'api.validation.offer.packageRequired' };
    }
    return { ok: true, packageUnit, packageAmount };
  }
  // zwykła jednostka → ignorujemy pola opakowania
  return { ok: true, packageUnit: null, packageAmount: null };
};

export const sanitizeOrNull = (description: string | null | undefined): string | null => {
  if (!description) return null;
  const clean = sanitizeDescription(description);
  return clean.length === 0 ? null : clean;
};

export interface CreateOfferContext {
  sellerId: number;
  userEmail: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Tworzy ofertę rolnika. `publish` → status 'active' + published_at=teraz,
 * inaczej 'draft'. Opis sanityzowany. Zwraca kopertę z { id }.
 */
export const create_offer = async (
  input: CreateOfferInput,
  ctx: CreateOfferContext,
): Promise<ApiEnvelope<{ id: number; photosFailed?: boolean } | null>> => {
  try {
    // Publikacja wymaga ustawionej lokalizacji gospodarstwa (oferta musi być znajdowalna).
    // Szkic (publish=false) bez tego wymogu.
    if (input.publish && !(await has_location(ctx.sellerId))) {
      return fail('api.offers.locationRequired');
    }

    const pkg = await resolvePackage(input.unitId, input.packageUnit, input.packageAmount);
    if (!pkg.ok) return fail(pkg.messageKey);

    const description = sanitizeOrNull(input.description);
    if (description && description.length > 5000) return fail('api.validation.offer.descriptionMax');

    const status = input.publish ? 'active' : 'draft';
    const publishedAt = input.publish ? new Date() : null;
    const durationDays = input.durationDays ?? null;
    // Zegar liczymy dopiero od publikacji; szkic dostanie expires_at przy publikacji.
    const expiresAt =
      input.publish && durationDays ? new Date(Date.now() + durationDays * 86_400_000) : null;

    let offerId: number;
    try {
      const [result] = await pool.execute<ResultSetHeader>(
        `INSERT INTO offers
           (seller_id, category_id, title, description, unit_id, package_unit, package_amount,
            pickup_crate, price_crate, pickup_self_harvest, price_self_harvest,
            quantity_available, min_purchase, pesticide_free, duration_days,
            status, published_at, expires_at)
         VALUES
           (:sellerId, :categoryId, :title, :description, :unitId, :packageUnit, :packageAmount,
            :pickupCrate, :priceCrate, :pickupSelfHarvest, :priceSelfHarvest,
            :quantityAvailable, :minPurchase, :pesticideFree, :durationDays,
            :status, :publishedAt, :expiresAt)`,
        {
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
          durationDays,
          status,
          publishedAt,
          expiresAt,
        },
      );
      offerId = result.insertId;
    } catch (e) {
      // FK kategorii (lub jednostki) nie istnieje → traktujemy jak błąd walidacji pola.
      if (typeof e === 'object' && e !== null && (e as { code?: string }).code === 'ER_NO_REFERENCED_ROW_2') {
        return fail('api.validation.offer.categoryRequired');
      }
      throw e;
    }

    // Błąd zapisu zdjęć NIE wywala utworzonej oferty, ale sygnalizujemy go (photosFailed),
    // żeby front pokazał nieblokujące ostrzeżenie zamiast „sukcesu" bez zdjęć.
    let photosFailed = false;
    if (input.photos && input.photos.length > 0) {
      try {
        await sync_offer_photos(offerId, input.photos, ctx.sellerId);
      } catch (e) {
        photosFailed = true;
        logger.error('sync_offer_photos nieudany po create', { err: e, offerId });
      }
    }

    try {
      await writeAudit({
        userId: ctx.sellerId,
        userEmail: ctx.userEmail,
        action: input.publish ? 'publish' : 'create',
        entityType: 'offer',
        entityId: offerId,
        dataAfter: { id: offerId, status },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt create_offer nieudany', { err: e, offerId });
    }

    return ok(input.publish ? 'api.offers.published' : 'api.offers.saved', {
      id: offerId,
      ...(photosFailed ? { photosFailed: true } : {}),
    });
  } catch (error) {
    logger.error('Błąd create_offer', { error });
    return fail('api.server.error');
  }
};
