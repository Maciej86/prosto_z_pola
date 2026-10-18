import { z } from 'zod';
import { generateText, NoAiModelsError, AllAiModelsFailedError } from '../ai/generate.js';
import { radarMessages, parseJsonArray } from '../marketing/prompts.js';
import { cronLogger } from '../logger.js';
import { fetchPublicText, RadarFetchError } from './net.js';
import { feedToText, htmlToText, parseFeed } from './parse.js';
import {
  get_radar_source,
  insert_radar_items,
  list_radar_sources,
  record_source_fetch,
  type NewRadarItem,
  type RadarSource,
} from '../../query/radar/radar.js';

// Jeden przebieg Radaru dla źródła: pobierz → (RSS: elementy kanału | strona: tekst) →
// AI wybiera wydarzenia i wyciąga datę/miejsce → zapis bez duplikatów.
// Bez modeli AI: kanał RSS i tak trafia do radaru (surowe tytuły), strona — nie.

const extractedSchema = z.object({
  title: z.string().trim().min(2).max(255),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  place: z.string().trim().max(160).nullable().optional(),
  url: z.string().trim().max(500).nullable().optional(),
  summary: z.string().trim().max(500).nullable().optional(),
});

const todayIso = (): string => new Date().toISOString().slice(0, 10);

/** Odrzuca daty nieistniejące (np. 2027-02-31) i wydarzenia, które już minęły. */
const futureDateOrNull = (d: string | null | undefined, today: string): string | null => {
  if (!d) return null;
  const parsed = new Date(`${d}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== d) return null;
  return d >= today ? d : null;
};

const absoluteUrl = (u: string | null | undefined, base: string): string | null => {
  if (!u) return null;
  try {
    const url = new URL(u, base);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
};

/** Zamienia odpowiedź modelu na pozycje radaru (z walidacją każdego pola). */
export const toRadarItems = (raw: unknown[], baseUrl: string, today = todayIso()): NewRadarItem[] =>
  raw.flatMap((entry) => {
    const r = extractedSchema.safeParse(entry);
    if (!r.success) return [];
    const eventDate = futureDateOrNull(r.data.date, today);
    // Wydarzenie z datą w przeszłości pomijamy; bez daty zostawiamy (do oceny człowieka).
    if (r.data.date && !eventDate) return [];
    return [{
      title: r.data.title,
      url: absoluteUrl(r.data.url, baseUrl),
      eventDate,
      place: r.data.place || null,
      summary: r.data.summary || null,
    }];
  });

export interface RadarRunResult {
  sourceId: number;
  status: 'ok' | 'error' | 'blocked';
  found: number;
  error?: string;
}

export const runRadarSource = async (source: RadarSource): Promise<RadarRunResult> => {
  try {
    const { text, finalUrl } = await fetchPublicText(source.url);
    const feed = source.kind === 'rss' ? parseFeed(text) : [];
    const input = source.kind === 'rss' ? feedToText(feed) : htmlToText(text, finalUrl);
    if (!input.trim()) {
      await record_source_fetch(source.id, { status: 'ok', found: 0 });
      return { sourceId: source.id, status: 'ok', found: 0 };
    }

    let items: NewRadarItem[];
    try {
      const ai = await generateText({
        purpose: 'radar',
        messages: radarMessages({ today: todayIso(), sourceName: source.name, text: input }),
        maxTokens: 1500,
        temperature: 0.1,
      });
      items = toRadarItems(parseJsonArray(ai.text) ?? [], finalUrl);
    } catch (err) {
      const noAi = err instanceof NoAiModelsError || err instanceof AllAiModelsFailedError;
      if (!noAi || source.kind !== 'rss') throw err;
      // Plan B dla RSS: surowe elementy kanału (bez daty wydarzenia) — człowiek oceni.
      items = feed.map((f) => ({ title: f.title, url: absoluteUrl(f.url, finalUrl), eventDate: null, place: null, summary: f.summary }));
    }

    const found = await insert_radar_items(source.id, items);
    await record_source_fetch(source.id, { status: 'ok', found });
    return { sourceId: source.id, status: 'ok', found };
  } catch (err) {
    const status = err instanceof RadarFetchError && err.kind === 'blocked' ? 'blocked' : 'error';
    const message =
      err instanceof NoAiModelsError
        ? 'Brak modeli AI — strona wymaga AI do odczytu wydarzeń'
        : err instanceof AllAiModelsFailedError
          ? 'Modele AI zawiodły'
          : (err as Error).message;
    await record_source_fetch(source.id, { status, error: message, found: 0 });
    return { sourceId: source.id, status, found: 0, error: message };
  }
};

/** Przebieg dla jednego źródła po id (przycisk „Pobierz teraz”). */
export const runRadarSourceById = async (id: number): Promise<RadarRunResult | null> => {
  const source = await get_radar_source(id);
  return source ? runRadarSource(source) : null;
};

/** Wszystkie włączone źródła po kolei (cron raz dziennie + przycisk „Pobierz wszystkie”). */
export const runRadar = async (): Promise<RadarRunResult[]> => {
  const results: RadarRunResult[] = [];
  for (const source of await list_radar_sources(true)) {
    results.push(await runRadarSource(source));
  }
  cronLogger.info('radar: przebieg zakończony', { results });
  return results;
};
