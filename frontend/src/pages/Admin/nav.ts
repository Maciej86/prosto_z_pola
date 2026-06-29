import type { LucideIcon } from 'lucide-react';
import { LayoutDashboard, Users, ShieldAlert, Mail, Flag, Megaphone, ScrollText, BarChart3, Store } from 'lucide-react';

/**
 * Pozycja nawigacji panelu admina.
 * - `soon` = moduł jeszcze niezaimplementowany (pozycja nieaktywna z plakietką „wkrótce").
 */
export interface AdminNavItem {
  to: string;
  labelKey: string;
  icon: LucideIcon;
  end?: boolean;
  soon?: boolean;
}

/** Pełna nawigacja panelu — jedno źródło prawdy. Aktywny tylko „Przegląd". */
export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { to: '/admin', labelKey: 'admin.nav.overview', icon: LayoutDashboard, end: true },
  { to: '/admin/uzytkownicy', labelKey: 'admin.nav.users', icon: Users },
  { to: '/admin/moderacja', labelKey: 'admin.nav.moderation', icon: ShieldAlert },
  { to: '/admin/wiadomosci', labelKey: 'admin.nav.messages', icon: Mail },
  { to: '/admin/zgloszenia', labelKey: 'admin.nav.reports', icon: Flag },
  { to: '/admin/ogloszenia', labelKey: 'admin.nav.broadcasts', icon: Megaphone },
  { to: '/admin/audit', labelKey: 'admin.nav.audit', icon: ScrollText, soon: true },
  { to: '/admin/statystyki', labelKey: 'admin.nav.stats', icon: BarChart3, soon: true },
  // Wyjście z panelu na publiczny katalog ofert (jak „Przeglądaj oferty" u klienta/rolnika).
  { to: '/', labelKey: 'admin.nav.browse', icon: Store, end: true },
];

/** Czy pozycja jest aktywna dla danej ścieżki (trasa `end` tylko przy dokładnym trafieniu). */
export const isAdminNavActive = (pathname: string, item: AdminNavItem): boolean =>
  item.end ? pathname === item.to : pathname.startsWith(item.to);
