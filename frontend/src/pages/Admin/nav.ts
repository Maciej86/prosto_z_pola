import type { LucideIcon } from 'lucide-react';
import { LayoutDashboard, Users, ShieldAlert, Mail, ScrollText, BarChart3 } from 'lucide-react';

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
  { to: '/admin/uzytkownicy', labelKey: 'admin.nav.users', icon: Users, soon: true },
  { to: '/admin/moderacja', labelKey: 'admin.nav.moderation', icon: ShieldAlert, soon: true },
  { to: '/admin/wiadomosci', labelKey: 'admin.nav.messages', icon: Mail, soon: true },
  { to: '/admin/audit', labelKey: 'admin.nav.audit', icon: ScrollText, soon: true },
  { to: '/admin/statystyki', labelKey: 'admin.nav.stats', icon: BarChart3, soon: true },
];

/** Czy pozycja jest aktywna dla danej ścieżki (trasa `end` tylko przy dokładnym trafieniu). */
export const isAdminNavActive = (pathname: string, item: AdminNavItem): boolean =>
  item.end ? pathname === item.to : pathname.startsWith(item.to);
