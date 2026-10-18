import type { LucideIcon } from 'lucide-react';
import { AtSign, Briefcase, Camera, Megaphone, UsersRound } from 'lucide-react';
import type { MarketingChannel } from '../../../../types/models';

// Kanały Studia — kolejność, ikony, limity i „otwórz z gotowym tekstem” (jeśli platforma pozwala).
// Limity i liczenie długości MUSZĄ być spójne z backendem (backend/src/lib/marketing/channels.ts).

export const CHANNEL_ORDER: MarketingChannel[] = ['facebook_page', 'instagram', 'linkedin', 'x', 'facebook_group'];

export const CHANNEL_ICONS: Record<MarketingChannel, LucideIcon> = {
  facebook_page: Megaphone,
  instagram: Camera,
  linkedin: Briefcase,
  x: AtSign,
  facebook_group: UsersRound,
};

export const CHANNEL_MAX: Record<MarketingChannel, number | null> = {
  facebook_page: null,
  instagram: 2200,
  linkedin: 3000,
  x: 280,
  facebook_group: null,
};

/** Długość tak, jak liczy ją platforma (X: każdy link = 23 znaki). */
export const channelLength = (channel: MarketingChannel, text: string): number =>
  channel === 'x' ? [...text.replace(/https?:\/\/\S+/g, 'x'.repeat(23))].length : [...text].length;

/**
 * Adres, pod którym platforma otworzy okno nowego posta. X i LinkedIn przyjmują gotowy tekst
 * w adresie (bez kopiowania); Facebook i Instagram nie pozwalają wstawić tekstu — tam kopiujemy.
 */
export const composeUrl = (channel: MarketingChannel, text: string, groupUrl?: string | null): string | null => {
  const q = encodeURIComponent(text);
  switch (channel) {
    case 'x':
      return `https://x.com/intent/post?text=${q}`;
    case 'linkedin':
      return `https://www.linkedin.com/feed/?shareActive=true&text=${q}`;
    case 'facebook_page':
      return 'https://www.facebook.com/';
    case 'instagram':
      return 'https://www.instagram.com/';
    case 'facebook_group':
      return groupUrl ?? null;
  }
};

/** Czy kanał przyjmuje tekst w adresie (wtedy przycisk „Otwórz z tekstem” wystarcza). */
export const prefillsText = (channel: MarketingChannel): boolean => channel === 'x' || channel === 'linkedin';

/** Ile dni minęło od daty ISO (null = nigdy). */
export const daysSince = (iso: string | null, now = Date.now()): number | null =>
  iso ? Math.floor((now - new Date(iso).getTime()) / 86_400_000) : null;

/** Zasada z planu 04: najwyżej 1 post miesięcznie w danej grupie. */
export const GROUP_POST_INTERVAL_DAYS = 30;
