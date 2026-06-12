import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Box, Text } from '@mantine/core';

const FOREST = '#21402C';
const HONEY = '#E0A219';
const CREAM = '#FBF8F0';

/**
 * Znaczek marki jako JEDEN samodzielny SVG:
 *  - tło: leśny „blob" z trzema zaokrąglonymi rogami i jednym ostrym (dolny-lewy),
 *    lekko obrócony — kształt z panelu rolnika,
 *  - kwiatek: `Flower2` (ten sam co na ekranie logowania) w kolorze miodu.
 *
 * Wszystko w viewBox 100×100, więc skaluje się ostro do dowolnego `size` (px).
 */
const LogoMark = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden="true">
    <g transform="rotate(-6 50 50)">
      <path
        d="M50 8 A42 42 0 0 1 92 50 A42 42 0 0 1 50 92 L11 92 A3 3 0 0 1 8 89 L8 50 A42 42 0 0 1 50 8 Z"
        fill={HONEY}
      />
      {/* Flower2 (lucide) — wyśrodkowany w blobie; rotate(6) kasuje przechył
          bloba (-6°), żeby łodyga stała pionowo, a tło zostało przekrzywione. */}
      <g
        transform="rotate(6 50 50) translate(27.2 27.2) scale(1.9)"
        stroke={FOREST}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <path d="M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1" />
        <circle cx="12" cy="8" r="2" />
        <path d="M12 10v12" />
        <path d="M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5Z" />
        <path d="M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5Z" />
      </g>
    </g>
  </svg>
);

interface LogoProps {
  /** Bok znaczka w px (napis skaluje się względem niego). Domyślnie 34. */
  size?: number;
  /** Pokaż napis „Prosto z Pola" obok znaczka. Domyślnie true. */
  withText?: boolean;
  /** Kolor napisu: `forest` na jasnym tle (domyślnie) / `cream` na ciemnym. */
  tone?: 'forest' | 'cream';
  /** Pokaż mały podpis (tagline) pod nazwą — używane na ekranie logowania. */
  showTagline?: boolean;
  /** Nadpisuje rozmiar czcionki nazwy (px). Domyślnie `size * 0.5`. */
  fz?: number;
  /** Jeśli podane, całość staje się linkiem (react-router) pod ten adres. */
  to?: string;
}

/**
 * Wspólne logo aplikacji — znaczek SVG + opcjonalny napis. Jedno źródło prawdy
 * dla nagłówków (homepage, panel rolnika) i ekranu logowania.
 */
export const Logo = ({
  size = 34,
  withText = true,
  tone = 'forest',
  showTagline = false,
  fz,
  to,
}: LogoProps) => {
  const { t } = useTranslation();
  const nameSize = fz ?? size * 0.5;

  const content = (
    <Box
      style={{ display: 'inline-flex', alignItems: 'center', gap: 12, textDecoration: 'none' }}
      aria-label={withText ? undefined : t('brand.name')}
    >
      <LogoMark size={size} />
      {withText && (
        <Box style={{ lineHeight: 1.05, minWidth: 0 }}>
          <Text
            component="span"
            ff="'Fraunces', serif"
            fw={600}
            fz={nameSize}
            c={tone === 'cream' ? undefined : 'forest.9'}
            style={tone === 'cream' ? { color: CREAM } : undefined}
          >
            {t('brand.name')}
          </Text>
          {showTagline && (
            <Text
              component="span"
              display="block"
              fw={500}
              fz={size * 0.24}
              style={{ color: tone === 'cream' ? 'rgba(251,248,240,0.6)' : undefined }}
              c={tone === 'cream' ? undefined : 'dimmed'}
            >
              {t('brand.tagline')}
            </Text>
          )}
        </Box>
      )}
    </Box>
  );

  return to ? (
    <Link to={to} style={{ textDecoration: 'none' }}>
      {content}
    </Link>
  ) : (
    content
  );
};
