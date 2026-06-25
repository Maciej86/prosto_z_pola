export type ModerationAction = 'edit' | 'hide' | 'restore' | 'delete';

const LEAD = { offer: 'Twoja oferta', event: 'Twoje wydarzenie' } as const;
const VERB: Record<ModerationAction, string> = {
  edit: 'została zmodyfikowana przez administrację.',
  hide: 'została ukryta przez administrację. Popraw treść — o przywróceniu decyduje administracja.',
  restore: 'została przywrócona przez administrację.',
  delete: 'została usunięta przez administrację.',
};

/** Treść powiadomienia do właściciela po akcji moderacyjnej. `reason` (opcjonalny) w nowej linii. */
export const buildModerationNotice = (
  action: ModerationAction,
  kind: 'offer' | 'event',
  title: string,
  reason?: string | null,
): string => {
  const base = `${LEAD[kind]} „${title}" ${VERB[action]}`;
  return reason && reason.trim() ? `${base}\nPowód: ${reason.trim()}` : base;
};

/** Treść powiadomienia do autora ukrytej opinii. Zawiera nazwę rolnika, którego opinia dotyczy. */
export const buildReviewHideNotice = (farmName: string, reason?: string | null): string => {
  const base =
    `Twoja opinia o gospodarstwie „${farmName}" została ukryta przez administrację. ` +
    `Popraw treść — o przywróceniu decyduje administracja.`;
  return reason && reason.trim() ? `${base}\nPowód: ${reason.trim()}` : base;
};
