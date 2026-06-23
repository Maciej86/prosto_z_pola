import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Box, Center, Loader } from '@mantine/core';
import classes from './Chat.module.css';

/**
 * Wspólna rama widoku rozmowy: leśny nagłówek (z „wstecz" na telefonie), przewijalny obszar
 * wiadomości i przyklejony kompozytor. `backTo` (Link — panel użytkownika) albo `onBack`
 * (callback — panel admina na stanie) renderuje przycisk „wstecz" tylko na telefonie.
 * `scrollKey` (np. id najnowszej wiadomości) wyzwala auto-scroll na dół po dopięciu nowej.
 * Obszar wiadomości przełącza stany: `loading` → loader; `isEmpty` → `emptySlot`; inaczej `children`.
 */
export const ChatThreadFrame = ({
  title,
  backLabel,
  backTo,
  onBack,
  scrollKey,
  loading = false,
  isEmpty = false,
  emptySlot,
  children,
  composer,
}: {
  title: string;
  backLabel: string;
  backTo?: string;
  onBack?: () => void;
  scrollKey: number | string | null;
  loading?: boolean;
  isEmpty?: boolean;
  emptySlot?: ReactNode;
  children: ReactNode;
  composer: ReactNode;
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastKey = useRef<number | string | null>(null);

  useEffect(() => {
    if (scrollKey !== null && scrollKey !== lastKey.current) {
      lastKey.current = scrollKey;
      bottomRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [scrollKey]);

  return (
    <div className={`${classes.panel} ${classes.thread}`}>
      <div className={classes.threadHead}>
        <Box hiddenFrom="md">
          {backTo ? (
            <Link to={backTo} className={classes.backBtn}>
              <span aria-hidden>←</span>
              {backLabel}
            </Link>
          ) : (
            <button type="button" onClick={onBack} className={classes.backBtn}>
              <span aria-hidden>←</span>
              {backLabel}
            </button>
          )}
        </Box>
        <h2 className={classes.threadTitle}>{title}</h2>
      </div>

      <div className={classes.messages}>
        {loading ? (
          <Center py="xl">
            <Loader color="forest" />
          </Center>
        ) : isEmpty ? (
          emptySlot
        ) : (
          children
        )}
        <div ref={bottomRef} />
      </div>

      <div className={classes.composer}>{composer}</div>
    </div>
  );
};
