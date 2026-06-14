import { pool } from '../../db/pool.js';
import type { LocationData } from './get_location.js';

/** Zapisuje lokalizację pola rolnika (cztery kolumny loc_*). */
export const update_location = async (userId: number, input: LocationData): Promise<void> => {
  await pool.execute(
    `UPDATE users SET loc_lat = :lat, loc_lng = :lng, loc_address = :address, loc_directions = :directions
      WHERE id = :userId`,
    {
      userId,
      lat: input.lat,
      lng: input.lng,
      address: input.address ?? null,
      directions: input.directions ?? null,
    },
  );
};
