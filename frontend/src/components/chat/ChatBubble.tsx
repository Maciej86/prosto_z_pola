import type { ReactNode } from 'react';
import { Text } from '@mantine/core';
import classes from './Chat.module.css';

/**
 * Wspólny bąbelek wiadomości. `mine` → po prawej (forest), w przeciwnym razie po lewej (szary).
 * `authorLabel` (opcjonalny) to drobny podpis nad treścią — używany po stronie panelu admina
 * do pokazania, który administrator pisał. Treść (`children`) renderuje konsument: panel
 * użytkownika może wstawić wzmianki/linki, panel admina zwykły tekst.
 */
export const ChatBubble = ({
  mine,
  time,
  authorLabel,
  children,
}: {
  mine: boolean;
  time: string;
  authorLabel?: string;
  children: ReactNode;
}) => (
  <div className={`${classes.bubble} ${mine ? classes.bubbleMine : classes.bubbleTheirs}`}>
    {authorLabel && <Text className={classes.bubbleAuthor}>{authorLabel}</Text>}
    <div>{children}</div>
    <Text className={classes.bubbleTime}>{time}</Text>
  </div>
);
