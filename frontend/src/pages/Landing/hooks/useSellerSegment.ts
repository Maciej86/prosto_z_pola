import { useSearchParams } from 'react-router-dom';
import { parseSegment, SELLER_SEGMENTS, type SellerSegment } from '../logic/segment';
import { track } from '../../../core/analytics/track';

/** Grupa sprzedających na /sprzedawaj, trzymana w `?dla=` (link z kampanii otwiera właściwą wersję). */
export const useSellerSegment = () => {
  const [params, setParams] = useSearchParams();
  const segment = parseSegment(params.get('dla'));

  const setSegment = (next: SellerSegment) => {
    const p = new URLSearchParams(params);
    p.set('dla', next);
    setParams(p, { replace: true, preventScrollReset: true });
    track('lp_segment_select', { segment: next });
  };

  /** „To ja” z sekcji „Dla kogo”: wybiera grupę i wraca na górę, do dopasowanego nagłówka. */
  const chooseAndScroll = (next: SellerSegment) => {
    setSegment(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return {
    segment,
    segments: SELLER_SEGMENTS,
    setSegment,
    chooseAndScroll,
    registerHref: `/rejestracja?rola=sprzedajacy&dla=${segment}`,
  };
};
