import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Anchor } from '@mantine/core';
import type { OfferMention } from '../../types/models';

export type MentionSegment =
  | { type: 'text'; value: string }
  | { type: 'mention'; id: number }
  | { type: 'url'; href: string };

const MENTION_RE = /\[\[offer:(\d+)\]\]/g;
// Tylko schematy http/https (anty-XSS: javascript:/data: itp. NIE są linkowane).
const URL_RE = /https?:\/\/[^\s]+/g;

/**
 * Podgląd ostatniej wiadomości na liście czatów. `null` = brak wiadomości; `''` = tombstone
 * (nadawca usunął konto); inaczej `prefix` + treść z tokenami ofert zamienionymi na 🔗.
 */
export const buildPreview = (
  lastBody: string | null,
  prefix: string,
  labels: { empty: string; deleted: string },
): string => {
  if (lastBody === null) return labels.empty;
  if (lastBody === '') return labels.deleted;
  return `${prefix}${lastBody.replace(MENTION_RE, '🔗').trim()}`;
};

/** Dzieli czysty fragment tekstu na segmenty tekstu i URL (gdy `autoLinkUrls`). Puste pomija. */
const splitText = (text: string, autoLinkUrls: boolean): MentionSegment[] => {
  if (!autoLinkUrls) return text ? [{ type: 'text', value: text }] : [];
  const out: MentionSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const start = m.index ?? 0;
    if (start > last) out.push({ type: 'text', value: text.slice(last, start) });
    out.push({ type: 'url', href: m[0] });
    last = start + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', value: text.slice(last) });
  return out;
};

/**
 * Rozbija treść wiadomości na segmenty: tekst, wzmianki ofert (token [[offer:ID]]) oraz —
 * gdy `autoLinkUrls` (tylko wiadomości administracji) — adresy http(s) jako segmenty url.
 */
export const splitMentions = (body: string, autoLinkUrls = false): MentionSegment[] => {
  const segments: MentionSegment[] = [];
  let lastIndex = 0;
  for (const m of body.matchAll(MENTION_RE)) {
    const start = m.index ?? 0;
    if (start > lastIndex) segments.push(...splitText(body.slice(lastIndex, start), autoLinkUrls));
    segments.push({ type: 'mention', id: Number(m[1]) });
    lastIndex = start + m[0].length;
  }
  if (lastIndex < body.length) segments.push(...splitText(body.slice(lastIndex), autoLinkUrls));
  return segments;
};

/**
 * Renderuje treść wiadomości: tekst + wzmianki ofert jako linki (tytuł z `mentions`,
 * fallback „oferta niedostępna" gdy oferta zniknęła) + — gdy `autoLinkUrls` — adresy http(s)
 * jako linki otwierane w nowej karcie. `unavailableLabel` z i18n.
 */
export const renderMessageBody = (
  body: string,
  mentions: OfferMention[],
  unavailableLabel: string,
  autoLinkUrls = false,
): ReactNode => {
  const titleById = new Map(mentions.map((m) => [m.id, m.title]));
  return splitMentions(body, autoLinkUrls).map((seg, i) => {
    if (seg.type === 'text') return <Fragment key={i}>{seg.value}</Fragment>;
    if (seg.type === 'url') {
      return (
        <Anchor key={i} href={seg.href} target="_blank" rel="noopener noreferrer" fw={600}>
          {seg.href}
        </Anchor>
      );
    }
    const title = titleById.get(seg.id) ?? null;
    if (!title) return <Fragment key={i}>[{unavailableLabel}]</Fragment>;
    return (
      <Anchor key={i} component={Link} to={`/oferta/${seg.id}`} fw={600}>
        {title}
      </Anchor>
    );
  });
};
