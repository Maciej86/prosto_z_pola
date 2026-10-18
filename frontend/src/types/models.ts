// Typy odwzorowujące tabele w bazie (backend/db/schema.sql).
// Współdzielone przez widoki i hooki.

import type { UnitForms } from '../core/format/units';

export type { UnitForms };

/** Strona wyników z paginacji kursorowej (kształt 1:1 z backendem). */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export type UserRole = 'farmer' | 'customer' | 'admin';
export type OfferStatus = 'draft' | 'scheduled' | 'active' | 'archived' | 'finished';
export type PackageUnit = 'kg' | 'piece';
export type PickupMethod = 'crate' | 'self_harvest';

export interface Unit {
  id: number;
  name: string;
  slug: string;
  isPackage: boolean;
  forms: UnitForms; // formy mianownika (1/2–4/5+) — jedno źródło prawdy do odmiany
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
}

export interface Offer {
  id: number;
  sellerId: number;
  categoryId: number;
  title: string;
  description: string | null;
  unitId: number;
  packageUnit: PackageUnit | null;
  packageAmount: number | null;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  minPurchase: number | null;
  pesticideFree: boolean;
  status: OfferStatus;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
}

/** Dane formularza oferty wysyłane do API (create/update). */
export interface OfferInput {
  title: string;
  categoryId: number;
  unitId: number;
  description: string | null;
  packageUnit: PackageUnit | null;
  packageAmount: number | null;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  minPurchase: number | null;
  durationDays: number | null;
  photos: string[];
}

/** Pełna oferta zwracana do edycji (GET /api/offers/:id). */
export interface OfferDetail extends OfferInput {
  id: number;
  status: OfferStatus;
  editable: boolean; // false, gdy oferta ma rezerwacje pending/confirmed (blokada edycji)
  isModerated: boolean; // true = oferta ukryta przez admina (Task 3 backend)
}

/** Pozycja PUBLICZNEGO katalogu ofert (strona główna) — to, co widzi klient bez logowania. */
export interface PublicOffer {
  id: number;
  title: string;
  description: string | null;
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  unitForms: UnitForms; // formy mianownika z bazy — do odmiany przez liczebnik
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  packageUnit: PackageUnit | null; // gdy jednostka = opakowanie: czym liczona zawartość
  packageAmount: number | null; // …i ile jej w opakowaniu (np. 0,9 kg)
  farmName: string | null;
  publishedAt: string | null;
  photos: string[]; // wszystkie URL-e zdjęć ([0] = główne)
}

/** Sprzedawca w szczegółach oferty (karta + modal profilu). */
export interface OfferSeller {
  sellerId: number;
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  thumbsUp: number;
  thumbsDown: number;
  locAddress: string | null;
  memberSince: number;
  activeOffers: number;
}

/** Publiczny profil gospodarstwa (strona /gospodarstwo) — kształt jak OfferSeller. */
export type PublicFarmer = OfferSeller;

/** Szczegóły publicznej oferty — nadzbiór PublicOffer (działa z useReserve.open). */
export interface PublicOfferDetail extends PublicOffer {
  address: string | null;
  directions: string | null;
  lat: number | null;
  lng: number | null;
  minPurchase: number | null;
  quantityAvailable: number | null;
  seller: OfferSeller;
}

/** Oferta na liście „Ulubione" — PublicOffer + stan dostępności (nakładka „wycofano"). */
export interface FavoriteOffer extends PublicOffer {
  status: OfferStatus;
  archivedReason: 'manual' | 'expired' | 'sold_out' | null;
}

// ---------------------------------------------------------------------------
//  REZERWACJE / OPINIE / WYDARZENIA
//  Na razie zasilane mockami (src/api/__mocks). Kształt celowo zbliżony do
//  przyszłych odpowiedzi API, żeby podmiana mocka na fetch była jednoliniowa.
// ---------------------------------------------------------------------------

/**
 * Cykl życia rezerwacji (luźna rezerwacja z CLAUDE.md):
 *  - 'pending'   — klient zgłosił, rolnik jeszcze nie odpowiedział,
 *  - 'confirmed' — rolnik potwierdził (warunek wystawienia opinii),
 *  - 'rejected'  — rolnik odrzucił,
 *  - 'cancelled' — klient wycofał,
 *  - 'fulfilled' — odebrane (po zeskanowaniu kodu QR przez rolnika).
 */
export type ReservationStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'fulfilled';

/**
 * Rezerwacja — wspólny kształt dla obu paneli (1:1 z odpowiedzią API). Ilości rozbite
 * na sposoby odbioru: `qtyCrate` (skrzynka) i `qtySelfHarvest` (samozbiór) — jedna
 * rezerwacja może mieć część gotową i część do zbioru; co najmniej jedna jest niepusta.
 * W panelu rolnika patrzymy na `customerName`, w panelu klienta na `farmName`.
 * `code` to tajny ładunek QR; rolnik skanuje → otwiera stronę podglądu/odbioru.
 */
export interface Reservation {
  id: number;
  status: ReservationStatus;
  code: string;
  createdAt: string;
  updatedAt: string;
  qtyCrate: number | null;
  qtySelfHarvest: number | null;
  priceCrate: number | null; // cena jednostkowa zamrożona z chwili rezerwacji (skrzynka)
  priceSelfHarvest: number | null; // …samozbiór
  unitName: string; // np. „za pęczek" (kontekst cenowy) — fallback, gdy brak form
  unitSlug: string; // kg/piece/bunch/package
  unitForms: UnitForms; // formy mianownika z bazy — do odmiany przez liczebnik
  offerId: number;
  offerTitle: string;
  offerPhoto: string | null; // główne zdjęcie oferty (URL) lub null
  farmerId: number;
  farmName: string | null;
  customerId: number;
  customerName: string;
  lat: number | null; // pinezka pola odbioru (z oferty) — null = brak lokalizacji
  lng: number | null;
  address: string | null;
  directions: string | null;
  farmerBlocked: boolean;   // rolnik zablokowany — ostrzeżenie w panelu klienta
  customerBlocked: boolean; // klient zablokowany — ostrzeżenie w panelu rolnika
  offerHiddenBy: 'farmer' | 'admin' | null; // oferta świadomie ukryta: 'farmer'=„Ukryj", 'admin'=moderacja, null=widoczna
}

/** Ocena społecznościowa: kciuk w górę / w dół (bez gwiazdek). */
export type ReviewVerdict = 'up' | 'down';

/**
 * Opinia o rolniku. W panelu rolnika lista „o mnie" (patrzymy na `authorName`),
 * w obu panelach lista „napisane przeze mnie" (patrzymy na `farmName`).
 */
export interface Review {
  id: number;
  verdict: ReviewVerdict;
  comment: string | null;
  farmerId: number;
  farmName: string | null; // COALESCE(farm_name, display_name) — w praktyce niepuste, ale API typuje nullowo
  authorId: number | null; // null = autor usunął konto (kciuk zostaje, comment wyczyszczony)
  authorName: string | null; // jw. — widok pokaże „Użytkownik usunięty"
  createdAt: string;
  isModerated: boolean; // true = opinia ukryta przez admina (moderated_at IS NOT NULL; moderated_by = tylko atrybucja)
}

/**
 * Wydarzenie u rolnika (np. dzień otwarty, zbiory). W panelu rolnika rozbite na
 * „organizuję" / „biorę udział"; klient widzi tylko „biorę udział".
 */
export interface Event {
  id: number;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  locationName: string | null;
  organizerId: number;
  organizerName: string;
}

/** Wydarzenie na liście „Organizuję" (panel rolnika) — Event + dane zarządcze. */
export interface MyEvent extends Event {
  coverUrl: string | null;
  hidden: boolean;
  isModerated: boolean; // moderated_by IS NOT NULL — wydarzenie zablokowane przez admina
  attendeeCount: number; // liczba zapisanych uczestników
}

export interface AttendeePreview {
  displayName: string | null; // null = uczestnik anonimowy (renderujemy emoji)
  avatarUrl: string | null;
}

export interface AttendanceSummary {
  attendeeCount: number;
  attendeesPreview: AttendeePreview[];
  youAttend: boolean;
}

/** Publiczne szczegóły wydarzenia (strona /wydarzenia/:slugId). Lokalizacja = pole organizatora. */
export interface PublicEventDetail {
  id: number;
  title: string;
  description: string | null;
  coverUrl: string | null;
  date: string; // 'YYYY-MM-DD'
  timeFrom: string | null; // 'HH:MM'
  timeTo: string | null; // 'HH:MM'
  scheduleMode: 'timed' | 'loose';
  schedule: { time: string; text: string }[];
  organizerId: number;
  organizerName: string;
  lat: number | null;
  lng: number | null;
  address: string | null;
  directions: string | null;
  attendeeCount: number;
  attendeesPreview: AttendeePreview[];
  youAttend: boolean;
}

// ---------------------------------------------------------------------------
//  WIADOMOŚCI (czaty klient ↔ rolnik)
// ---------------------------------------------------------------------------

/** Wzmianka oferty rozwiązana z tokenu [[offer:ID]] (title=null gdy oferta zniknęła). */
export interface OfferMention {
  id: number;
  title: string | null;
}

/** Pojedyncza wiadomość w czacie. `mentions` = oferty wspomniane w `body`. `senderId` = null → nadawca usunął konto (tombstone). */
export interface Message {
  id: number;
  conversationId: number;
  senderId: number | null;
  body: string;
  createdAt: string;
  mentions: OfferMention[];
}

/** Podsumowanie czatu na liście. Pola `other*` = null, gdy druga strona usunęła konto. */
export interface ConversationSummary {
  id: number;
  kind: 'peer' | 'admin';
  otherId: number | null;
  otherDisplayName: string | null;
  otherFarmName: string | null;
  otherAvatarUrl: string | null;
  otherRole: UserRole | null;
  lastBody: string | null;
  lastSenderId: number | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

/** Metadane wątku — tożsamość drugiej strony (do nagłówka rozmowy). `other*` = null, gdy druga strona usunęła konto. */
export interface ConversationMeta {
  id: number;
  otherId: number | null;
  otherDisplayName: string | null;
  otherFarmName: string | null;
  otherAvatarUrl: string | null;
  otherRole: UserRole | null;
}

/** Oferta do podpowiedzi `@`. */
export interface MentionableOffer {
  id: number;
  title: string;
}

/** Pozycja listy ofert w panelu (z nazwami kategorii i jednostki do kart). */
export interface OfferListItem {
  id: number;
  title: string;
  description: string | null;
  status: OfferStatus;
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  archivedReason: 'manual' | 'expired' | 'sold_out' | null;
  expiresAt: string | null;
  createdAt: string;
  isModerated: boolean; // true = oferta zablokowana przez admina (moderated_by IS NOT NULL)
  photos: string[]; // wszystkie URL-e zdjęć w kolejności ([0] = główne)
}

/** Użytkownik w panelu administratora (lista + akcje). */
export interface AdminUser {
  id: number;
  email: string;
  role: UserRole;
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  emailVerifiedAt: string | null;
  blockedAt: string | null;
  createdAt: string;
  thumbsUp: number;
  thumbsDown: number;
}

/** Filtr roli na liście użytkowników panelu admina. */
export type AdminUserRoleFilter = 'all' | 'farmer' | 'customer' | 'admin' | 'blocked';

// ---------------------------------------------------------------------------
//  ROZMOWY ADMINISTRACJI (panel admina — czat admin ↔ użytkownik)
// ---------------------------------------------------------------------------

/** Podsumowanie wątku administracji na liście (panel admina). */
export interface AdminConversationSummary {
  userId: number;
  userDisplayName: string | null;
  userRole: 'farmer' | 'customer' | null;
  lastBody: string | null;
  lastFromAdmin: boolean | null;
  lastSenderAdminName: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

// ---------------------------------------------------------------------------
//  MODERACJA OFERT I WYDARZEŃ (panel admina)
// ---------------------------------------------------------------------------

/** Wydarzenie na liście moderacji (panel admina — /api/admin/events). */
export interface ModerationEvent {
  id: number;
  title: string;
  organizerId: number;
  organizerName: string | null;
  eventDate: string; // 'YYYY-MM-DD'
  hidden: boolean;
  isModerated: boolean;
  createdAt: string;
}

/** Opinia w widoku moderacji panelu admina. */
export interface ModerationReview {
  id: number;
  verdict: ReviewVerdict;
  comment: string | null;
  farmerId: number;
  farmName: string | null;
  authorId: number | null;
  authorName: string | null;
  isModerated: boolean;
  createdAt: string;
}

/** Oferta na liście moderacji (panel admina — /api/admin/offers). */
export interface ModerationOffer {
  id: number;
  title: string;
  status: OfferStatus;
  sellerId: number;
  sellerName: string | null;
  isModerated: boolean;
  archivedReason: 'manual' | 'expired' | 'sold_out' | null;
  createdAt: string;
}

/** Pojedyncza wiadomość w wątku administracji. */
export interface AdminThreadMessage {
  id: number;
  fromAdmin: boolean;
  senderAdminName: string | null;
  body: string;
  createdAt: string;
  mentions: OfferMention[]; // oferty wspomniane w body (token [[offer:ID]]) — do linków
}

// ---------------------------------------------------------------------------
//  ZGŁOSZENIA TREŚCI (panel admina — moduł 2B2)
// ---------------------------------------------------------------------------

export type ReportContentType = 'offer' | 'event' | 'review';
export type ReportReason = 'spam' | 'fraud' | 'offensive' | 'misleading' | 'other';

/** Grupa zgłoszeń jednej treści w kolejce admina. */
export interface ReportGroup {
  contentType: ReportContentType;
  contentId: number;
  count: number;
  openCount: number;
  reasons: Record<ReportReason, number>;
  latestAt: string;
  title: string | null;   // null = treść niedostępna
  ownerName: string | null;
  isModerated: boolean | null; // null = treść niedostępna (usunięta); true = ukryta moderacyjnie; false = widoczna
}

/** Pojedyncze zgłoszenie (rozwinięcie grupy). */
export interface ReportItem {
  id: number;
  reporterName: string | null;
  reason: ReportReason;
  comment: string | null;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

// ---------------------------------------------------------------------------
//  AUDIT LOG (panel admina)
// ---------------------------------------------------------------------------

export type AuditAction =
  | 'create' | 'update' | 'archive' | 'restore' | 'publish' | 'hard_delete'
  | 'login' | 'logout' | 'register' | 'email_verify_sent' | 'email_verified' | 'email_verify_resent'
  | 'password_reset_requested' | 'password_reset' | 'password_change' | 'account_delete'
  | 'block_user' | 'unblock_user' | 'promote_to_admin' | 'demote_from_admin' | 'admin_message'
  | 'moderate_hide' | 'moderate_restore' | 'admin_edit' | 'broadcast';

export type AuditEntityType =
  | 'offer' | 'event' | 'review' | 'user' | 'broadcast' | 'message' | 'reservation' | 'photo';

/** Wpis audit logu w widoku admina. */
export interface AuditRow {
  id: number;
  userId: number | null;
  userEmail: string | null;     // null = akcja systemowa / konto usunięte
  action: string;
  entityType: string;
  entityId: number | null;
  dataBefore: unknown;          // sparsowany JSON lub null
  dataAfter: unknown;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

/** Filtry przeglądarki audit logu (from/to jako ISO string). */
export interface AuditLogFilters {
  action?: string;
  entityType?: string;
  q?: string;
  from?: string;
  to?: string;
}

// ---------------------------------------------------------------------------
//  WIADOMOŚCI SYSTEMOWE — BROADCAST (panel admina)
// ---------------------------------------------------------------------------

export type BroadcastAudience = 'all' | 'farmers' | 'customers';

/** Ogłoszenie systemowe w widoku panelu admina (historia). */
export interface Broadcast {
  id: number;
  audience: BroadcastAudience;
  subject: string;
  body: string;
  createdAt: string;
  createdByName: string | null; // null = konto autora usunięte
}

/** Ogłoszenie systemowe w widoku użytkownika (zakładka „Ogłoszenia"). */
export interface Announcement {
  id: number;
  subject: string;
  body: string;
  createdAt: string;
  isUnread: boolean;
}

// --- Statystyki panelu admina (Punkt 5) ---
export type StatsPeriod = 7 | 30 | 90;

export interface AdminStatsSummary {
  users: { farmer: number; customer: number; admin: number; blocked: number };
  offers: { draft: number; scheduled: number; active: number; archived: number; finished: number };
  reservations: { pending: number; confirmed: number; rejected: number; cancelled: number; fulfilled: number };
  events: { upcoming: number; past: number; hidden: number };
  reviews: { up: number; down: number; hidden: number };
  reports: { open: number };
}

export interface TrendPoint { date: string; value: number }
export interface RegistrationTrendPoint { date: string; farmer: number; customer: number }
export interface AdminStatsTrends {
  days: StatsPeriod;
  registrations: RegistrationTrendPoint[];
  offers: TrendPoint[];
  reservations: TrendPoint[];
  events: TrendPoint[];
}

// --- Analityka zdarzeń (track() → /admin/analityka) ---
export interface AnalyticsDailyPoint { date: string; views: number; visitors: number }
export interface AnalyticsEventRow { event: string; count: number; visits: number }
export interface AnalyticsPathRow { path: string; views: number; visits: number }
export interface AnalyticsCampaignRow {
  source: string | null;
  medium: string | null;
  campaign: string | null;
  visits: number;
  ctaVisits: number;
  registrations: number;
}
export interface AnalyticsCountRow { key: string; visits: number }
export interface AnalyticsFunnel { landing: number; cta: number; registration: number }

export interface AdminAnalyticsReport {
  days: StatsPeriod;
  totals: { events: number; views: number; visits: number };
  daily: AnalyticsDailyPoint[];
  events: AnalyticsEventRow[];
  paths: AnalyticsPathRow[];
  campaigns: AnalyticsCampaignRow[];
  referrers: AnalyticsCountRow[];
  devices: AnalyticsCountRow[];
  funnel: AnalyticsFunnel;
}

// --- Marketing: Modele AI (/admin/modele-ai) ---
export type AiProvider = 'groq' | 'cloudflare' | 'gemini' | 'openrouter' | 'ollama' | 'anthropic' | 'custom';

export interface AiModel {
  id: number;
  label: string;
  provider: AiProvider;
  baseUrl: string;
  model: string;
  /** Ostatnie 4 znaki klucza (pełny klucz nigdy nie wraca z backendu). */
  keyLast4: string | null;
  priority: number;
  enabled: boolean;
  lastOkAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  usageToday: { ok: number; failed: number; tokens: number };
}

export interface AiModelInput {
  label: string;
  provider: AiProvider;
  baseUrl: string;
  model: string;
  apiKey?: string;
  enabled?: boolean;
  clearKey?: boolean;
}

export interface AiTestResult { sample: string; latencyMs: number }

/** Model do formularza edycji — z kluczem w jawnej postaci (tylko GET /models/:id). */
export interface AiModelWithKey extends AiModel { apiKey: string | null }

// --- Marketing: Studio treści (/admin/studio) ---
export type MarketingChannel = 'facebook_page' | 'instagram' | 'linkedin' | 'x' | 'facebook_group';
export type MarketingPostStatus = 'draft' | 'review' | 'approved' | 'published' | 'archived';
export type MarketingPostAction = 'submit' | 'approve' | 'reopen' | 'archive';

export interface ComplianceIssue {
  code: string;
  severity: 'block' | 'warn';
  match?: string;
}

export interface MarketingVariant {
  channel: MarketingChannel;
  body: string;
  aiModelLabel: string | null;
  groupId: number | null;
  publishedAt: string | null;
  publishedUrl: string | null;
  /** Link z UTM dla tego kanału (np. do wklejenia w bio na Instagramie). */
  link: string | null;
  issues: ComplianceIssue[];
}

export interface MarketingPost {
  id: number;
  title: string;
  brief: string;
  linkPath: string | null;
  utmCampaign: string | null;
  status: MarketingPostStatus;
  plannedFor: string | null;
  radarItemId: number | null;
  approvedAt: string | null;
  updatedAt: string;
  variants: MarketingVariant[];
}

export interface MarketingPostSummary {
  id: number;
  title: string;
  status: MarketingPostStatus;
  plannedFor: string | null;
  channels: MarketingChannel[];
  publishedChannels: MarketingChannel[];
  updatedAt: string;
}

export interface MarketingPostInput {
  title: string;
  brief: string;
  linkPath?: string | null;
  utmCampaign?: string | null;
  plannedFor?: string | null;
  channels: MarketingChannel[];
}

export interface GenerateVariantsResult {
  post: MarketingPost;
  errors: { channel: MarketingChannel; message: string }[];
}

// --- Marketing: grupy i asystent odpowiedzi (/admin/asystent) ---
export type GroupAudience = 'sellers' | 'buyers' | 'gardens' | 'mixed';

export interface MarketingGroup {
  id: number;
  name: string;
  url: string;
  audience: GroupAudience;
  adminOk: boolean;
  note: string | null;
  lastPostedAt: string | null;
}

export type MarketingGroupInput = Omit<MarketingGroup, 'id' | 'lastPostedAt'>;

export type ReplyGoal = 'help' | 'answer' | 'invite_sellers' | 'invite_buyers';

export interface ReplySuggestion { text: string; issues: ComplianceIssue[] }

export interface MarketingReply {
  id: number;
  groupId: number | null;
  groupName: string | null;
  postUrl: string | null;
  reply: string;
  createdAt: string;
}

// --- Marketing: Radar wydarzeń (/admin/radar) ---
export type RadarItemStatus = 'new' | 'relevant' | 'dismissed' | 'used';

export interface RadarSource {
  id: number;
  name: string;
  url: string;
  kind: 'rss' | 'page';
  enabled: boolean;
  lastFetchedAt: string | null;
  lastStatus: 'ok' | 'error' | 'blocked' | null;
  lastError: string | null;
  lastFound: number | null;
}

export type RadarSourceInput = Pick<RadarSource, 'name' | 'url' | 'kind' | 'enabled'>;

export interface RadarItem {
  id: number;
  sourceId: number;
  sourceName: string;
  title: string;
  url: string | null;
  eventDate: string | null;
  place: string | null;
  summary: string | null;
  status: RadarItemStatus;
  createdAt: string;
}

export interface OwnEvent { id: number; title: string; eventDate: string; organizer: string }

export interface RadarRunResult { sourceId: number; status: 'ok' | 'error' | 'blocked'; found: number; error?: string }
