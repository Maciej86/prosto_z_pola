/**
 * Współdzielone formatery dat (pl-PL). Trzymamy je w jednym miejscu, żeby cały
 * panel używał spójnego zapisu („14 czerwca 2026", „14 cze 2026, 09:30").
 */
const dateFmt = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

const dateTimeFmt = new Intl.DateTimeFormat('pl-PL', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** Sama data: „14 czerwca 2026". */
export const formatDate = (iso: string): string => dateFmt.format(new Date(iso));

/** Data z godziną: „14 cze 2026, 09:30". */
export const formatDateTime = (iso: string): string => dateTimeFmt.format(new Date(iso));
