import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, Skeleton } from '@mantine/core';
import { Heart } from 'lucide-react';
import { useFavorites, type FavoriteType } from '../../hooks/useFavorites';
import { assetUrl } from '../../api/uploads';
import { ICON_CRATE, ICON_SELF } from '../pickupIcons';
import { packageContents } from '../../core/format/units';
import classes from './OfferCard.module.css';

/** Gotowe (rozwiązane) dane do karty — wspólne dla katalogu i podglądu w formularzu. */
export interface OfferCardData {
  title: string;
  categoryIcon: string | null;
  categoryName: string | null;
  unitName: string;
  packageUnit?: 'kg' | 'piece' | null; // gdy jednostka = opakowanie: zawartość liczona w…
  packageAmount?: number | null; // …i ile jej w opakowaniu (np. 0,9 kg)
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  farmName: string | null;
  photos?: string[]; // surowe URL-e z bazy ([0] = główne); assetUrl zastosujemy w środku
  description?: string | null;
}

/** Czy HTML opisu zawiera realny tekst (po usunięciu tagów) — pusty edytor daje np. `<p></p>`. */
const hasText = (html?: string | null): html is string =>
  !!html && html.replace(/<[^>]*>/g, '').trim().length > 0;

/** Cena sformatowana po polsku (2,40). null/0 → null. */
const fmtPrice = (v: number | null): string | null =>
  v == null || v <= 0 ? null : v.toFixed(2).replace('.', ',');

// Zwinięta wysokość = 3 linie przy line-height 1.55.
const COLLAPSED_MAX_H = '4.65em';

/**
 * Jedno zdjęcie kadru z własnym skeletonem i płynnym pojawieniem. Renderowane z `key={src}`
 * (w miejscu użycia), więc zmiana zdjęcia REMONTUJE komponent → zdjęcie ładuje się dopiero
 * po przełączeniu (lazy: w DOM jest tylko aktualny kadr), a skeleton pokazuje się do `onLoad`.
 */
const CardPhoto = ({ src }: { src: string }) => {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {!loaded && <Skeleton className={classes.ocardMediaSkeleton} radius={0} />}
      <img
        src={assetUrl(src)}
        alt=""
        className={classes.ocardMediaImg}
        style={{ opacity: loaded ? 1 : 0 }}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
      />
    </>
  );
};

/**
 * Opis oferty z rozwijaniem — mechanizm 1:1 z podglądu na koncie rolnika: animacja
 * `max-height` między 3 liniami a pełną wysokością (scrollHeight). Rośnie w przepływie;
 * to KARTA (a nie sam opis) jest na czas rozwinięcia wyjmowana z siatki — patrz OfferCard.
 */
const CardDescription = ({
  html,
  expanded,
  onToggle,
}: {
  html: string;
  expanded: boolean;
  onToggle: () => void;
}) => {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  const [maxH, setMaxH] = useState<string>(COLLAPSED_MAX_H);

  // Pomiar w jednym miejscu: czy treść wystaje poza 3 linie (→ pokazać „Rozwiń") oraz
  // wysokość docelowa animacji (rozwinięty = pełny scrollHeight, zwinięty = 3 linie).
  // Re-pomiar po DOCZYTANIU FONTÓW (zmieniają wysokość tekstu → inaczej granicznie 3-liniowy
  // opis mógłby nie pokazać „Rozwiń") i przy RESIZE (rozwinięty opis przyciąłby się, gdy
  // kolumna zwęża się na breakpointach). scrollHeight ignoruje max-height → daje pełną wysokość.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      // „Wystaje" liczymy jako: pełna wysokość treści (scrollHeight ignoruje max-height)
      // > wysokość 3 linii. NIE używamy clientHeight — w stanie ROZWINIĘTYM clientHeight
      // = pełna wysokość, więc po zwinięciu „Rozwiń" błędnie znikał. Tu pomiar jest
      // niezależny od tego, czy opis jest aktualnie rozwinięty.
      const lineH = parseFloat(getComputedStyle(el).lineHeight) || 0;
      setOverflowing(lineH > 0 && el.scrollHeight > lineH * 3 + 1);
      setMaxH(expanded ? `${el.scrollHeight}px` : COLLAPSED_MAX_H);
    };
    measure();
    let active = true;
    void document.fonts?.ready?.then(() => {
      if (active) measure();
    });
    window.addEventListener('resize', measure);
    return () => {
      active = false;
      window.removeEventListener('resize', measure);
    };
  }, [expanded, html]);

  return (
    <div className={classes.descBox}>
      <div className={classes.descWrap}>
        <div
          ref={ref}
          // Opis sanityzowany na zapisie (backend) / treść autora (formularz) — render HTML bezpieczny.
          className={`${classes.descText} ${classes.descAnim}`}
          style={{ maxHeight: maxH }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {overflowing && (
          <div
            aria-hidden
            className={`${classes.descFade} ${expanded ? classes.descFadeHidden : ''}`}
          />
        )}
      </div>
      {(overflowing || expanded) && (
        <button type="button" className={classes.descMore} onClick={onToggle}>
          {t(expanded ? 'browse.card.showLess' : 'browse.card.showMore')}
        </button>
      )}
    </div>
  );
};

/**
 * Wspólna karta oferty „jak u klienta". Używana w publicznym katalogu (z linkiem do
 * oferty) ORAZ w podglądzie na koncie rolnika (`inert` — bez linków i aktywnych akcji).
 * Obie wersje są zawsze 1:1.
 *
 * Rozwijanie opisu w KATALOGU: po kliknięciu cała karta dostaje `position: absolute`
 * wewnątrz swojej komórki (która zachowuje zwiniętą wysokość), więc karta rośnie i
 * NACHODZI na karty poniżej, a siatka się nie rozjeżdża. Po zwinięciu (po animacji)
 * wraca do przepływu. W podglądzie (`inert`) karta po prostu rośnie — modal się przewija.
 *
 * - `to`     — ścieżka do szczegółów oferty; gdy podana i NIE `inert`, zdjęcie i tytuł są linkami.
 * - `inert`  — tryb podglądu: nic nie nawiguje, serce jest tylko dekoracją (wyłączone).
 */
export const OfferCard = ({
  data,
  to,
  inert = false,
  onReserve,
  tag,
  subtitle,
  meta,
  actionLabel,
  favType,
  favId,
}: {
  data: OfferCardData;
  to?: string;
  inert?: boolean;
  /** Akcja „Zarezerwuj odbiór" (katalog). Brak = przycisk dekoracyjny (np. podgląd). */
  onReserve?: () => void;
  /** Slot nad tytułem zamiast pigułki kategorii (np. status wydarzenia). */
  tag?: ReactNode;
  /** Tekst pod tytułem zamiast nazwy gospodarstwa (np. licznik uczestników). */
  subtitle?: ReactNode;
  /** Slot zamiast bloku cen (np. data + godziny wydarzenia). Ten sam kontener (border/wyśrodkowanie). */
  meta?: ReactNode;
  /** Etykieta przycisku akcji (domyślnie „Zarezerwuj odbiór"). */
  actionLabel?: string;
  /** Typ ulubionego (offer/event) — gdy podany z `favId`, serce jest aktywne (toggle). */
  favType?: FavoriteType;
  /** ID rekordu do ulubionych (oferta/wydarzenie). */
  favId?: number;
}) => {
  const { t } = useTranslation();
  const linkable = !!to && !inert;

  const fav = useFavorites();
  const favOn = !inert && favType != null && favId != null && fav.isFavorite(favType, favId);

  const cellRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  // Karuzela zdjęć: indeks aktywnego kadru. `current` chroni przed wyjściem poza zakres,
  // gdy lista zdjęć się skróci (np. usunięcie zdjęcia w podglądzie formularza).
  const photos = data.photos ?? [];
  const [active, setActive] = useState(0);
  const current = active < photos.length ? active : 0;
  // Przypięta wysokość komórki; `!= null` oznacza zarazem, że karta jest wyjęta z siatki
  // (absolutna). Jeden stan zamiast dwóch — brak ryzyka rozjechania `floating` i `cellH`.
  const [cellH, setCellH] = useState<number | null>(null);
  const floating = cellH != null;

  // Sprzątanie ewentualnego timera przy odmontowaniu.
  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const toggle = () => {
    if (expanded) {
      // Zwijanie: animuj opis w dół, a po animacji (czas > transition w CSS) wróć kartę do przepływu.
      setExpanded(false);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCellH(null), 320);
    } else {
      // Rozwijanie: przypnij komórkę do bieżącej (zwiniętej) wysokości i wyjmij kartę z siatki.
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setCellH(cellRef.current?.offsetHeight ?? null);
      setExpanded(true);
    }
  };

  const crate = data.pickupCrate ? fmtPrice(data.priceCrate) : null;
  const self = data.pickupSelfHarvest ? fmtPrice(data.priceSelfHarvest) : null;
  // Pokazujemy każdą cenę, którą rolnik podał — żadna nie jest „podstawowa".
  // Tylko do odbioru → tylko ona; tylko samozbiór → tylko on; obie → obie.
  const priceRows = [
    crate && { icon: ICON_CRATE, label: t('browse.card.pickupCrate'), value: crate },
    self && { icon: ICON_SELF, label: t('browse.card.pickupSelfHarvest'), value: self },
  ].filter(Boolean) as { icon: string; label: string; value: string }[];
  // Gdy jednostka = opakowanie, do nazwy jednostki dopisujemy zawartość: „za opakowanie (0,9 kg)".
  const pkg = packageContents(data.packageAmount, data.packageUnit, (u) =>
    t(`units.packageShort.${u}`),
  );
  const title = data.title.trim() || t('browse.card.untitled');

  // Zdjęcie/tytuł owijamy w <Link> tylko gdy karta jest klikalna (katalog); inaczej zwykły element.
  const wrap = (children: ReactNode, className: string) =>
    linkable ? (
      <Link to={to!} className={className}>
        {children}
      </Link>
    ) : (
      <div className={className}>{children}</div>
    );

  const card = (
    <article className={`${classes.ocard} ${floating ? classes.ocardFloat : ''}`}>
      {wrap(
        <>
          {photos.length > 0 ? (
            // `key={src}` → przełączenie kadru remontuje <CardPhoto>, więc nowe zdjęcie
            // ładuje się dopiero po kliknięciu kropki (lazy) i pokazuje skeleton.
            <CardPhoto key={photos[current]} src={photos[current]} />
          ) : (
            <span className={classes.ocardEmoji}>{data.categoryIcon ?? '🧺'}</span>
          )}
          <button
            type="button"
            className={`${classes.ocardFav} ${inert ? classes.ocardFavInert : ''} ${favOn ? classes.ocardFavOn : ''}`}
            aria-label={t(favOn ? 'browse.card.favRemove' : 'browse.card.favAdd')}
            aria-pressed={!inert && favType != null ? favOn : undefined}
            disabled={inert}
            // Serce jest wewnątrz linku — blokujemy nawigację, przełączamy ulubione.
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (favType != null && favId != null) fav.toggle(favType, favId);
            }}
          >
            <Heart size={17} fill={inert || favOn ? 'currentColor' : 'none'} />
          </button>
          {/* Przełącznik zdjęć — tylko gdy zdjęć jest więcej niż jedno. Cała „pigułka" jest
              WARSTWĄ łapiącą kliknięcia (też w odstępy między kropkami), więc klik w pasek
              NIE nawiguje do oferty — znika problem przypadkowego wejścia w ofertę. */}
          {photos.length > 1 && (
            <div className={classes.ocardDots} onClick={(e) => e.preventDefault()}>
              {photos.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  className={`${classes.ocardDot} ${i === current ? classes.ocardDotActive : ''}`}
                  aria-label={t('browse.card.photoDot', { n: i + 1 })}
                  aria-current={i === current}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setActive(i);
                  }}
                />
              ))}
            </div>
          )}
        </>,
        classes.ocardMedia,
      )}

      <div className={classes.ocardBody}>
        {/* Nagłówek: kategoria + tytuł + gospodarstwo w jednym bloku o STAŁEJ wysokości,
            wyśrodkowanym w pionie — dzięki temu karty mają równą wysokość niezależnie od
            długości tytułu (krótki vs łamany na 2 linie). */}
        <div className={classes.ocardHead}>
          <div className={classes.ocardTags}>
            {tag ??
              (data.categoryName && (
                <span className={`${classes.pill} ${classes.pillMoss}`}>
                  {data.categoryIcon} {data.categoryName}
                </span>
              ))}
          </div>
          {/* `title` = pełna nazwa w tooltipie, bo wyświetlana jest przycięta do 2 linii. */}
          {wrap(
            <h3 className={classes.ocardTitle} title={title}>
              {title}
            </h3>,
            classes.ocardTitleLink,
          )}
          {subtitle != null ? (
            <p className={classes.ocardBy}>{subtitle}</p>
          ) : (
            data.farmName && <p className={classes.ocardBy}>{data.farmName}</p>
          )}
        </div>

        {/* Ceny: jednostka raz na górze (wyśrodkowana), pod ceną sposób odbioru. Gdy są dwie
            ceny — obok siebie ze słowem „lub" pośrodku. Układ ma tę samą wysokość dla 1 i 2 cen. */}
        <div className={classes.ocardPrices}>
          {meta ?? (priceRows.length === 0 ? (
            <span className={classes.ocardPick}>{t('browse.card.noPrice')}</span>
          ) : (
            <>
              <span className={classes.ocardUnit}>
                {data.unitName}
                {pkg && ` (${pkg})`}
              </span>
              <div className={priceRows.length === 2 ? classes.ocardPriceCols : undefined}>
                {priceRows.map((p, i) => (
                  // Stabilny klucz po ikonie sposobu odbioru (🧺/🍂), nie po tłumaczonej etykiecie.
                  <Fragment key={p.icon}>
                    {i > 0 && <span className={classes.ocardOr}>{t('browse.card.or')}</span>}
                    <div className={classes.ocardPriceItem}>
                      <strong className={classes.ocardPriceVal}>{p.value} zł</strong>
                      <span className={classes.ocardPick}>
                        {p.icon} {p.label}
                      </span>
                    </div>
                  </Fragment>
                ))}
              </div>
            </>
          ))}
        </div>

        {hasText(data.description) && (
          <CardDescription html={data.description} expanded={expanded} onToggle={toggle} />
        )}

        {/* Rozpórka dosuwa przycisk do samego dołu karty (i gwarantuje minimalny odstęp).
            Bo opis rośnie nad przyciskiem, przycisk schodzi razem z tekstem. */}
        <div className={classes.spacer} />
        {/* Akcja na dole karty: otwiera modal rezerwacji. Bez `onReserve` (np. podgląd
            w formularzu) przycisk jest dekoracyjny i wyłączony. */}
        <Button
          color="forest.9"
          radius="md"
          fullWidth
          disabled={inert || !onReserve}
          onClick={onReserve}
        >
          {actionLabel ?? t('browse.card.reserve')}
        </Button>
      </div>
    </article>
  );

  // Podgląd (inert): karta wprost w przepływie (modal sam się przewija).
  if (inert) return card;

  // Katalog: komórka siatki, która przy rozwinięciu trzyma zwiniętą wysokość (karta wychodzi nad nią).
  return (
    <div
      ref={cellRef}
      className={classes.cardCell}
      style={cellH != null ? { height: cellH } : undefined}
    >
      {card}
    </div>
  );
};
