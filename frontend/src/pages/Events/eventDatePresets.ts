import type { Dayjs } from 'dayjs';

// Presety dat = skróty wyliczające konkretny zakres from/to (te same parametry co kalendarz).
// Aktywność presetu jest DERYWOWANA (matchPreset) — nie przechowujemy „wybranego presetu".
export type DatePresetId = 'today' | 'next7';

export const DATE_PRESETS: DatePresetId[] = ['today', 'next7'];

const FMT = 'YYYY-MM-DD';

/** Zakres dla danego presetu względem „dziś". next7 obejmuje nadchodzący (też długi) weekend. */
export const presetRange = (id: DatePresetId, today: Dayjs): { from: string; to: string } => {
  const base = today.startOf('day');
  if (id === 'today') return { from: base.format(FMT), to: base.format(FMT) };
  return { from: base.format(FMT), to: base.add(6, 'day').format(FMT) };
};

/** Który preset (jeśli którykolwiek) daje dokładnie taki zakres dla „dziś"; inaczej null. */
export const matchPreset = (from: string, to: string, today: Dayjs): DatePresetId | null => {
  for (const id of DATE_PRESETS) {
    const r = presetRange(id, today);
    if (r.from === from && r.to === to) return id;
  }
  return null;
};
