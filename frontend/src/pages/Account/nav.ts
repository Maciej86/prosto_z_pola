import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  ShoppingBasket,
  ClipboardList,
  CalendarCheck,
  ThumbsUp,
  MapPin,
  Settings,
  Plus,
  Store,
  Mail,
  Megaphone,
} from 'lucide-react';
import type { UserRole } from '../../types/models';

/**
 * Jedna pozycja nawigacji panelu rolnika.
 * - `to`      — ścieżka trasy (react-router),
 * - `labelKey`— klucz i18n etykiety (zero tekstu na sztywno, zgodnie z CLAUDE.md),
 * - `icon`    — ikona z lucide-react,
 * - `end`     — dopasowanie DOKŁADNE (dla trasy indeksowej `/konto`, żeby nie była
 *               aktywna na każdej podstronie zaczynającej się od `/konto`).
 */
export interface AccountNavItem {
  to: string;
  labelKey: string;
  icon: LucideIcon;
  end?: boolean;
}

/**
 * Pełna nawigacja boczna (navbar) — JEDNO źródło prawdy. Kolejność wg częstości
 * użycia. „Dodaj ofertę" NIE jest tu pozycją — to przycisk na zakładce Oferty.
 *
 * Zakładka „Oferty" jest TYLKO dla rolnika — klient nie wystawia ofert, więc
 * `getAccountNavItems` wycina ją dla roli innej niż `farmer`.
 */
const ALL_NAV_ITEMS: AccountNavItem[] = [
  { to: '/konto', labelKey: 'account.nav.overview', icon: LayoutDashboard, end: true },
  { to: '/konto/oferty', labelKey: 'account.nav.offers', icon: ShoppingBasket },
  { to: '/konto/rezerwacje', labelKey: 'account.nav.reservations', icon: ClipboardList },
  { to: '/konto/wiadomosci', labelKey: 'messages.nav', icon: Mail },
  { to: '/konto/ogloszenia', labelKey: 'account.nav.announcements', icon: Megaphone },
  { to: '/konto/wydarzenia', labelKey: 'account.nav.events', icon: CalendarCheck },
  { to: '/konto/opinie', labelKey: 'account.nav.reviews', icon: ThumbsUp },
  { to: '/konto/lokalizacja', labelKey: 'account.nav.location', icon: MapPin },
  { to: '/konto/ustawienia', labelKey: 'account.nav.settings', icon: Settings },
  // Wyjście z panelu na publiczną stronę główną z wszystkimi ofertami (ostatnia pozycja).
  { to: '/', labelKey: 'account.nav.browse', icon: Store, end: true },
];

/** Pozycje dostępne wyłącznie dla rolnika (ukrywane dla klienta). */
const FARMER_ONLY_PATHS = new Set(['/konto/oferty']);

/** Nawigacja boczna dopasowana do roli zalogowanego użytkownika. */
export const getAccountNavItems = (role: UserRole | null): AccountNavItem[] =>
  role === 'farmer' ? ALL_NAV_ITEMS : ALL_NAV_ITEMS.filter((i) => !FARMER_ONLY_PATHS.has(i.to));

/**
 * Dolny pasek — TYLKO na telefonie. Trzy skróty „na już". Rolnik: Dodaj ofertę,
 * Rezerwacje, Przegląd. Klient nie dodaje ofert — zamiast tego skrót do przeglądania.
 */
const FARMER_BOTTOM_BAR: AccountNavItem[] = [
  { to: '/konto/oferty/nowa', labelKey: 'account.bottomBar.add', icon: Plus },
  { to: '/konto/rezerwacje', labelKey: 'account.bottomBar.reservations', icon: ClipboardList },
  { to: '/konto', labelKey: 'account.bottomBar.overview', icon: LayoutDashboard, end: true },
];

const CUSTOMER_BOTTOM_BAR: AccountNavItem[] = [
  { to: '/', labelKey: 'account.bottomBar.browse', icon: Store, end: true },
  { to: '/konto/rezerwacje', labelKey: 'account.bottomBar.reservations', icon: ClipboardList },
  { to: '/konto', labelKey: 'account.bottomBar.overview', icon: LayoutDashboard, end: true },
];

/** Dolny pasek skrótów dopasowany do roli. */
export const getAccountBottomBarItems = (role: UserRole | null): AccountNavItem[] =>
  role === 'farmer' ? FARMER_BOTTOM_BAR : CUSTOMER_BOTTOM_BAR;

/**
 * Czy pozycja jest aktywna dla danej ścieżki. Trasa indeksowa (`end`) tylko przy
 * dokładnym trafieniu; pozostałe również na podstronach (`/konto/oferty/nowa`
 * podświetla „Oferty").
 */
export const isAccountNavActive = (pathname: string, item: AccountNavItem): boolean =>
  item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);
