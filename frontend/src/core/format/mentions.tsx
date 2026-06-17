import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Anchor } from '@mantine/core';
import type { OfferMention } from '../../types/models';

export type MentionSegment =
  | { type: 'text'; value: string }
  | { type: 'mention'; id: number };

const MENTION_RE = /\[\[offer:(\d+)\]\]/g;

/** Rozbija treść wiadomości na segmenty tekstu i wzmianek ofert (token [[offer:ID]]). */
export const splitMentions = (body: string): MentionSegment[] => {
  const segments: MentionSegment[] = [];
  let lastIndex = 0;
  for (const m of body.matchAll(MENTION_RE)) {
    const start = m.index ?? 0;
    if (start > lastIndex) segments.push({ type: 'text', value: body.slice(lastIndex, start) });
    segments.push({ type: 'mention', id: Number(m[1]) });
    lastIndex = start + m[0].length;
  }
  if (lastIndex < body.length) segments.push({ type: 'text', value: body.slice(lastIndex) });
  return segments;
};

/**
 * Renderuje treść wiadomości: tekst + wzmianki ofert jako linki (tytuł z `mentions`,
 * fallback „oferta niedostępna" gdy oferta zniknęła). `unavailableLabel` z i18n.
 */
export const renderMessageBody = (
  body: string,
  mentions: OfferMention[],
  unavailableLabel: string,
): ReactNode => {
  const titleById = new Map(mentions.map((m) => [m.id, m.title]));
  return splitMentions(body).map((seg, i) => {
    if (seg.type === 'text') return <Fragment key={i}>{seg.value}</Fragment>;
    const title = titleById.get(seg.id) ?? null;
    if (!title) return <Fragment key={i}>[{unavailableLabel}]</Fragment>;
    return (
      <Anchor key={i} component={Link} to={`/oferta/${seg.id}`} fw={600}>
        {title}
      </Anchor>
    );
  });
};
