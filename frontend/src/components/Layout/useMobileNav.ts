import { useState } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Szuflada nawigacji na telefonie. Zapamiętujemy lokalizację, przy której ją otwarto —
 * po przejściu na inną stronę sama się zamyka (bez efektu ustawiającego stan).
 */
export const useMobileNav = () => {
  const { key } = useLocation();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const opened = openAt === key;

  return {
    opened,
    toggle: () => setOpenAt(opened ? null : key),
    close: () => setOpenAt(null),
  };
};
