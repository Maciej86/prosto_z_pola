import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { create_radar_source, delete_radar_source, insert_radar_items, list_radar_items, set_radar_item_status } from '../radar';

let sourceId = 0;

beforeAll(async () => {
  sourceId = await create_radar_source({ name: 'Test: kalendarz', url: 'https://example.com/kalendarz', kind: 'page' });
});
afterAll(async () => {
  await delete_radar_source(sourceId); // kaskadowo usuwa pozycje
});

describe('radar items', () => {
  it('duplikaty z tego samego źródła pomija; przeszłe wydarzenia chowa w „nowych”', async () => {
    const items = [
      { title: 'Jarmark testowy', url: 'https://example.com/j', eventDate: '2099-08-29', place: 'Nowy Tomyśl', summary: null },
      { title: 'Festyn miniony', url: null, eventDate: '2000-01-01', place: null, summary: null },
    ];
    expect(await insert_radar_items(sourceId, items)).toBe(2);
    expect(await insert_radar_items(sourceId, items)).toBe(0);

    const fresh = (await list_radar_items('new')).filter((i) => i.sourceId === sourceId);
    expect(fresh.map((i) => i.title)).toEqual(['Jarmark testowy']);
    expect(fresh[0]).toMatchObject({ eventDate: '2099-08-29', sourceName: 'Test: kalendarz' });

    await set_radar_item_status(fresh[0].id, 'relevant');
    expect((await list_radar_items('relevant')).some((i) => i.id === fresh[0].id)).toBe(true);
  });
});
