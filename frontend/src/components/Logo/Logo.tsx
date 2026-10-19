import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Box, Text } from '@mantine/core';

// Te same wartości co bąble numerów kroków (offer/OfferForm.module.css):
// tło leśne #21402c, znak miodowy #e7aa1d.
const FOREST = '#21402C';
const HONEY = '#E7AA1D';
const CREAM = '#FBF8F0';

/**
 * Znaczek marki jako JEDEN samodzielny SVG:
 *  - tło: „blob" z trzema zaokrąglonymi rogami i jednym ostrym (dolny-lewy),
 *    lekko obrócony — TEN SAM kształt co bąble numerów kroków w formularzu
 *    (`border-radius: 50% 50% 50% 6px`),
 *  - kwiatek: `Flower2` (ten sam co na ekranie logowania).
 *
 * Kolory zależą od `tone` — na jasnym tle leśny blob + miodowy kwiatek (spójnie
 * z bąblami kroków: leśne tło, miodowy znak); na ciemnym tle odwrotnie, żeby
 * znaczek był czytelny. ViewBox 100×100 → skaluje się ostro do dowolnego `size`.
 */
// Cień tylko tam, gdzie logo zlewa się z tłem (ciemny panel logowania) — na
// jasnym tle panelu rolnika/homepage znaczek jest czytelny bez cienia.
// Kolor miodowy (jak kwiatek) → ciepła poświata, która odcina leśny blob od
// ciemnego, leśnego tła lepiej niż ciemny cień.
const MARK_SHADOW = 'drop-shadow(0 4px 14px rgba(231, 170, 29, 0.55))';

const LogoMark = ({ size, shadow }: { size: number; shadow: boolean }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 100 100"
    fill="none"
    aria-hidden="true"
    style={{ filter: shadow ? MARK_SHADOW : undefined, overflow: 'visible' }}
  >
    {/* Blob = dokładnie `border-radius: 50% 50% 50% 6px` bąbla kroku: trzy rogi
        w pełni zaokrąglone (r=44 = pół boku), dolny-lewy ostry (r=6). Bez obrotu —
        ostry róg celuje prosto w dół-lewo, tak jak w numerkach kroków. */}
    <path
      d="M50 6 A44 44 0 0 1 94 50 A44 44 0 0 1 50 94 L12 94 A6 6 0 0 1 6 88 L6 50 A44 44 0 0 1 50 6 Z"
      fill={FOREST}
    />
    {/* Flower2 (lucide) — wyśrodkowany w blobie, łodyga pionowa (bez rotacji). */}
    <g
      transform="translate(27.2 27.2) scale(1.9)"
      stroke={HONEY}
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
  </svg>
);

interface LogoProps {
  /** Bok znaczka w px (napis skaluje się względem niego). Domyślnie 34. */
  size?: number;
  /** Pokaż napis z nazwą marki (`brand.name`) obok znaczka. Domyślnie true. */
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
      <LogoMark size={size} shadow={tone === 'cream'} />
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
