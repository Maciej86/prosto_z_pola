/** Procent pozytywnych opinii; null gdy brak jakichkolwiek (0/0). */
export const reputationPercent = (up: number, down: number): number | null =>
  up + down === 0 ? null : Math.round((up / (up + down)) * 100);
