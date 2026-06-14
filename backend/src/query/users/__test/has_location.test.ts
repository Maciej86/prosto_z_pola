import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../db/pool.js', () => ({ pool: { execute: vi.fn() } }));

import { pool } from '../../../db/pool.js';
import { has_location } from '../has_location.js';

const mockExec = pool.execute as unknown as ReturnType<typeof vi.fn>;

describe('has_location', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('true gdy lat i lng ustawione', async () => {
    mockExec.mockResolvedValue([[{ loc_lat: '52.1', loc_lng: '19.2' }]]);
    expect(await has_location(1)).toBe(true);
  });

  it('false gdy brak wiersza (user nie istnieje)', async () => {
    mockExec.mockResolvedValue([[]]);
    expect(await has_location(1)).toBe(false);
  });

  it('false gdy lat null', async () => {
    mockExec.mockResolvedValue([[{ loc_lat: null, loc_lng: '19.2' }]]);
    expect(await has_location(1)).toBe(false);
  });

  it('false gdy lng null', async () => {
    mockExec.mockResolvedValue([[{ loc_lat: '52.1', loc_lng: null }]]);
    expect(await has_location(1)).toBe(false);
  });
});
