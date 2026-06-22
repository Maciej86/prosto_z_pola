import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { OfferSeller } from '../offers/get_public_offer.js';

interface DbRow extends RowDataPacket {
  id: number;
  display_name: string;
  farm_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  thumbs_up: number;
  thumbs_down: number;
  loc_address: string | null;
  created_at: string | Date;
  activeOffers: number;
}

/**
 * Publiczny profil gospodarstwa (rolnika) do strony /gospodarstwo/:id. Kształt =
 * OfferSeller (ten sam blok co w szczegółach oferty). Zwraca `null`, gdy konto nie
 * istnieje lub nie jest rolnikiem (trasa → 404). Liczba aktywnych ofert liczona dynamicznie.
 */
export const get_public_farmer = async (id: number): Promise<OfferSeller | null> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT u.id, u.display_name, u.farm_name, u.avatar_url, u.bio,
            u.thumbs_up, u.thumbs_down, u.loc_address, u.created_at,
            (SELECT COUNT(*) FROM offers WHERE seller_id = u.id AND status = 'active') AS activeOffers
       FROM users u
      WHERE u.id = :id AND u.role = 'farmer' AND u.blocked_at IS NULL
      LIMIT 1`,
    { id },
  );
  const r = rows[0];
  if (!r) return null;
  return {
    sellerId: r.id,
    displayName: r.display_name,
    farmName: r.farm_name,
    avatarUrl: r.avatar_url,
    bio: r.bio,
    thumbsUp: Number(r.thumbs_up),
    thumbsDown: Number(r.thumbs_down),
    locAddress: r.loc_address,
    memberSince: new Date(r.created_at).getFullYear(),
    activeOffers: Number(r.activeOffers),
  };
};
