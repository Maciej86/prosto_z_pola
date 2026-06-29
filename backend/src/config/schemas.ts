import { z } from 'zod';

// Reguła siły hasła — MUSI być spójna z frontem (frontend/src/pages/Login/useRegisterForm.ts).
export const PASSWORD_MIN = 8;
export const PASSWORD_HAS_DIGIT = /[0-9]/;
export const PASSWORD_HAS_SPECIAL = /[^A-Za-z0-9]/;

/**
 * Schemat rejestracji. `message` w każdej regule to KLUCZ TŁUMACZENIA — front go tłumaczy.
 * Rejestracją można założyć tylko konto 'farmer' lub 'customer' (nie 'admin').
 */
export const registerSchema = z.object({
  email: z.email({ message: 'api.validation.email.invalid' }).max(255, 'api.validation.email.max'),
  // bcrypt liczy tylko pierwsze 72 bajty — ograniczamy jawnie, żeby nie zwodzić.
  password: z
    .string()
    .min(PASSWORD_MIN, 'api.validation.password.min')
    .max(72, 'api.validation.password.max')
    .regex(PASSWORD_HAS_DIGIT, 'api.validation.password.digit')
    .regex(PASSWORD_HAS_SPECIAL, 'api.validation.password.special'),
  displayName: z
    .string()
    .trim()
    .min(2, 'api.validation.displayName.min')
    .max(80, 'api.validation.displayName.max'),
  role: z.enum(['farmer', 'customer'], { message: 'api.validation.role.invalid' }),
  farmName: z.string().trim().max(160, 'api.validation.farmName.max').optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;

/**
 * Schemat logowania. Hasła NIE walidujemy regułami siły (to weryfikuje rejestracja) —
 * tu wystarczy, że jest niepuste. `message` to KLUCZ i18n.
 */
export const loginSchema = z.object({
  email: z.email({ message: 'api.validation.email.invalid' }).max(255, 'api.validation.email.max'),
  password: z.string().min(1, 'api.validation.password.required'),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Body trasy POST /api/auth/verify. `message` to KLUCZ i18n. */
export const verifyEmailSchema = z.object({
  token: z.string().min(1, 'api.validation.token.required').max(64, 'api.validation.token.max'),
});
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

/** Body trasy POST /api/auth/resend-verification. */
export const resendVerificationSchema = z.object({
  email: z.email({ message: 'api.validation.email.invalid' }).max(255, 'api.validation.email.max'),
});
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;

/** Body trasy POST /api/auth/forgot-password. */
export const forgotPasswordSchema = z.object({
  email: z.email({ message: 'api.validation.email.invalid' }).max(255, 'api.validation.email.max'),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

/**
 * Body trasy POST /api/auth/reset-password. Token z linku + nowe hasło
 * (te same reguły siły co przy rejestracji). `message` to KLUCZ i18n.
 */
export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'api.validation.token.required').max(64, 'api.validation.token.max'),
  password: z
    .string()
    .min(PASSWORD_MIN, 'api.validation.password.min')
    .max(72, 'api.validation.password.max')
    .regex(PASSWORD_HAS_DIGIT, 'api.validation.password.digit')
    .regex(PASSWORD_HAS_SPECIAL, 'api.validation.password.special'),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2, 'api.validation.displayName.min').max(80, 'api.validation.displayName.max'),
  farmName: z.string().trim().max(160, 'api.validation.farmName.max').nullable().optional(),
  bio: z.string().max(20000, 'api.validation.bio.max').nullable().optional(),
  avatarUrl: z.string().regex(/^\/upload\/\d+\/avatar-[0-9a-f-]+\.webp$/, 'api.account.photoInvalid').nullable().optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

// Zmiana hasła wymaga bieżącego hasła (weryfikacja w trasie) — front dodatkowo pilnuje
// zgodności dwóch pól na nowe hasło. Backend waliduje obecność bieżącego i siłę nowego.
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'api.validation.password.required'),
  newPassword: z.string()
    .min(PASSWORD_MIN, 'api.validation.password.min')
    .max(72, 'api.validation.password.max')
    .regex(PASSWORD_HAS_DIGIT, 'api.validation.password.digit')
    .regex(PASSWORD_HAS_SPECIAL, 'api.validation.password.special'),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const deleteAccountSchema = z.object({ currentPassword: z.string().min(1, 'api.validation.password.required') });
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

/** Lokalizacja pola rolnika. lat/lng albo oba ustawione, albo oba null („nie da się połowy"). */
export const updateLocationSchema = z
  .object({
    lat: z.number().min(-90, 'api.validation.location.lat').max(90, 'api.validation.location.lat').nullable(),
    lng: z.number().min(-180, 'api.validation.location.lng').max(180, 'api.validation.location.lng').nullable(),
    address: z.string().trim().max(255, 'api.validation.location.addressMax').nullable().optional(),
    directions: z.string().trim().max(255, 'api.validation.location.directionsMax').nullable().optional(),
  })
  .refine((v) => (v.lat === null) === (v.lng === null), {
    message: 'api.validation.location.coordsRequired',
    path: ['lat'],
  });
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;

/**
 * Pola oferty wspólne dla tworzenia i edycji. `message` = KLUCZ i18n.
 * UWAGA: reguła „jednostka=opakowanie wymaga package_*" NIE jest tu — zależy od
 * `units.is_package` z bazy, więc walidujemy ją w zapytaniu (create/update_offer).
 */
const offerObject = z.object({
  title: z.string().trim().min(2, 'api.validation.offer.titleMin').max(40, 'api.validation.offer.titleMax'),
  categoryId: z.number({ message: 'api.validation.offer.categoryRequired' }).int().positive('api.validation.offer.categoryRequired'),
  unitId: z.number({ message: 'api.validation.offer.unitRequired' }).int().positive('api.validation.offer.unitRequired'),
  description: z.string().max(20000, 'api.validation.offer.descriptionMax').nullable().optional(),
  packageUnit: z.enum(['kg', 'piece']).nullable().optional(),
  packageAmount: z.number().positive('api.validation.offer.packageAmount').nullable().optional(),
  pickupCrate: z.boolean(),
  priceCrate: z.number().positive('api.validation.offer.price').nullable().optional(),
  pickupSelfHarvest: z.boolean(),
  priceSelfHarvest: z.number().positive('api.validation.offer.price').nullable().optional(),
  quantityAvailable: z.number().nonnegative('api.validation.offer.nonNegative').nullable().optional(),
  minPurchase: z.number().nonnegative('api.validation.offer.nonNegative').nullable().optional(),
  // Pole usunięte z formularza — opcjonalne (domyślnie false). Kolumna w bazie
  // zostaje (DEFAULT 0), więc łatwo przywrócić, gdyby wróciło do UI.
  pesticideFree: z.boolean().default(false),
  // Czas trwania oferty: 7/14/30 dni. Po publikacji liczymy z niego expires_at.
  durationDays: z
    .union([z.literal(7), z.literal(14), z.literal(30)], { message: 'api.validation.offer.duration' })
    .nullable()
    .optional(),
  // Format URL waliduje schemat (defense-in-depth: tylko ścieżki /upload/<id>/<uuid>.webp);
  // przynależność do konkretnego rolnika sprawdza trasa (isOwnedPhotoUrl) — schemat nie zna sellerId.
  photos: z
    .array(z.string().regex(/^\/upload\/\d+\/[0-9a-f-]+\.webp$/, 'api.validation.offer.photo'))
    .max(3, 'api.validation.offer.photosMax')
    .optional(),
});

/**
 * Reguły zależności między polami (odbiór + ceny) — wspólne dla obu schematów.
 * Typowane na `offerObject` (pola bazowe); schemat z `publish` to nadzbiór, więc
 * predykaty działają na nim bez zmian. Każda reguła: [predykat, opcje refine].
 */
type OfferFields = z.infer<typeof offerObject>;
const pickupRules: Array<[(v: OfferFields) => boolean, { message: string; path: string[] }]> = [
  [(v) => v.pickupCrate || v.pickupSelfHarvest, { message: 'api.validation.offer.pickupRequired', path: ['pickupCrate'] }],
  [
    (v) => !v.pickupCrate || (v.priceCrate != null && v.priceCrate > 0),
    { message: 'api.validation.offer.priceCrateRequired', path: ['priceCrate'] },
  ],
  [
    (v) => !v.pickupSelfHarvest || (v.priceSelfHarvest != null && v.priceSelfHarvest > 0),
    { message: 'api.validation.offer.priceSelfHarvestRequired', path: ['priceSelfHarvest'] },
  ],
];

/** Tworzenie oferty: pola + flaga `publish` (true → status active, false → draft). */
export const createOfferSchema = pickupRules.reduce(
  (schema, [check, opts]) => schema.refine(check, opts),
  offerObject.extend({ publish: z.boolean().default(false) }) as z.ZodType<OfferFields & { publish: boolean }>,
);
export type CreateOfferInput = z.infer<typeof createOfferSchema>;

/** Edycja oferty: te same pola (bez `publish` — status zmienia osobna trasa w ③). */
export const updateOfferSchema = pickupRules.reduce(
  (schema, [check, opts]) => schema.refine(check, opts),
  offerObject as z.ZodType<OfferFields>,
);
export type UpdateOfferInput = z.infer<typeof updateOfferSchema>;

/**
 * Rezerwacja odbioru z katalogu. Ilości rozbite na sposoby odbioru (skrzynka /
 * samozbiór) — jedna rezerwacja może mieć część gotową i część do zbioru. Co najmniej
 * jedna ilość musi być podana i dodatnia (resztę weryfikuje serwer względem oferty).
 */
export const createReservationSchema = z
  .object({
    offerId: z.number().int().positive({ message: 'api.validation.reservation.offerRequired' }),
    qtyCrate: z
      .number()
      .positive('api.validation.reservation.qtyPositive')
      .max(100000, 'api.validation.reservation.qtyMax')
      .nullable()
      .optional(),
    qtySelfHarvest: z
      .number()
      .positive('api.validation.reservation.qtyPositive')
      .max(100000, 'api.validation.reservation.qtyMax')
      .nullable()
      .optional(),
    message: z.string().trim().max(500, 'api.validation.reservation.messageMax').optional(),
  })
  .refine((d) => d.qtyCrate != null || d.qtySelfHarvest != null, {
    message: 'api.validation.reservation.qtyRequired',
    path: ['qtyCrate'],
  });
export type CreateReservationInput = z.infer<typeof createReservationSchema>;

/**
 * Wystawienie/edycja opinii o rolniku. Łapka góra/dół obowiązkowa, komentarz opcjonalny.
 * „Jedna opinia na rolnika" i zakaz samooceny pilnuje też baza (UNIQUE + CHECK).
 */
export const upsertReviewSchema = z.object({
  farmerId: z.number().int().positive({ message: 'api.validation.review.farmerRequired' }),
  verdict: z.enum(['up', 'down'], { message: 'api.validation.review.verdictRequired' }),
  comment: z.string().trim().max(500, 'api.validation.review.commentMax').optional(),
});
export type UpsertReviewInput = z.infer<typeof upsertReviewSchema>;

/**
 * Wysłanie wiadomości. Cel: ALBO istniejący wątek (`conversationId`, pisanie z panelu),
 * ALBO oferta (`offerId`, pisanie ze strony oferty — wątek znajdziemy/utworzymy, a do
 * treści doklei się token oferty), ALBO rolnik bez oferty (`farmerId`, pisanie ze strony
 * gospodarstwa — wątek bez tokenu oferty). Dokładnie jeden z trzech musi być podany.
 * Treść: czysty tekst, niepusty po trim, do 500 znaków. `message` = KLUCZ i18n.
 */
export const sendMessageSchema = z
  .object({
    offerId: z.number().int().positive().optional(),
    conversationId: z.number().int().positive().optional(),
    farmerId: z.number().int().positive().optional(),
    body: z.string().trim().min(1, 'api.validation.message.required').max(500, 'api.validation.message.max'),
  })
  .refine(
    (d) => [d.offerId, d.conversationId, d.farmerId].filter((v) => v != null).length === 1,
    { message: 'api.validation.message.targetRequired', path: ['body'] },
  );
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const adminMessageBodySchema = z.object({
  body: z.string().trim().min(1, 'api.validation.message.required').max(500, 'api.validation.message.max'),
});
export type AdminMessageBodyInput = z.infer<typeof adminMessageBodySchema>;

const EVENT_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EVENT_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const EVENT_SCHEDULE_MAX = 10;
export const EVENT_NAME_MIN = 2;
export const EVENT_NAME_MAX = 120;

// Sprawdza, że 'YYYY-MM-DD' to realna data (odrzuca np. 2026-02-31).
const isCalendarDate = (s: string): boolean => {
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

// 'HH:MM' lub '' → '' traktujemy jako brak (undefined).
const optionalTime = z.preprocess(
  (v) => (v === '' || v == null ? undefined : v),
  z.string().regex(EVENT_TIME_RE, 'api.validation.event.timeFormat').optional(),
);

const eventScheduleItem = z.object({
  time: z.string().default(''),
  text: z.string().default(''),
});

const eventObject = z.object({
  name: z.string().trim().min(EVENT_NAME_MIN, 'api.validation.event.nameMin').max(EVENT_NAME_MAX, 'api.validation.event.nameMax'),
  date: z
    .string()
    .regex(EVENT_DATE_RE, 'api.validation.event.dateRequired')
    .refine(isCalendarDate, 'api.validation.event.dateInvalid'),
  timeFrom: optionalTime,
  timeTo: optionalTime,
  description: z.string().max(20000, 'api.validation.event.descriptionMax').nullable().optional(),
  photos: z
    .array(z.string().regex(/^\/upload\/\d+\/[0-9a-f-]+\.webp$/, 'api.validation.event.photo'))
    .min(1, 'api.validation.event.photoRequired')
    .max(1, 'api.validation.event.photosMax'),
  scheduleMode: z.enum(['timed', 'loose'], { message: 'api.validation.event.scheduleMode' }),
  schedule: z.array(eventScheduleItem).default([]),
});

/**
 * Tworzenie wydarzenia. superRefine waliduje reguły między-polowe i pozycje harmonogramu;
 * transform CZYŚCI harmonogram: odsiewa wiersze bez treści (nawet z godziną), a w trybie
 * 'loose' zeruje godziny. `message` = KLUCZ i18n.
 */
export const createEventSchema = eventObject
  .superRefine((v, ctx) => {
    // Opis wymagany — niepusty po usunięciu znaczników HTML (pusty edytor daje np. '<p></p>').
    if ((v.description ?? '').replace(/<[^>]*>/g, '').trim() === '') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'api.validation.event.descriptionRequired', path: ['description'] });
    }
    // Termin = data (regex wyżej) + godzina rozpoczęcia. Godzina zakończenia opcjonalna.
    if (!v.timeFrom) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'api.validation.event.timeFromRequired', path: ['timeFrom'] });
    }
    if (v.timeFrom && v.timeTo && v.timeTo <= v.timeFrom) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'api.validation.event.timeOrder', path: ['timeTo'] });
    }
    const kept = v.schedule.filter((it) => it.text.trim() !== '');
    if (kept.length > EVENT_SCHEDULE_MAX) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'api.validation.event.scheduleMax', path: ['schedule'] });
    }
    if (v.scheduleMode === 'timed') {
      v.schedule.forEach((it, i) => {
        if (it.text.trim() !== '' && it.time !== '' && !EVENT_TIME_RE.test(it.time)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'api.validation.event.timeFormat', path: ['schedule', i, 'time'] });
        }
      });
    }
  })
  .transform((v) => ({
    name: v.name,
    date: v.date,
    timeFrom: v.timeFrom ?? null,
    timeTo: v.timeTo ?? null,
    description: v.description ?? null,
    photos: v.photos ?? [],
    scheduleMode: v.scheduleMode,
    schedule: v.schedule
      .filter((it) => it.text.trim() !== '')
      .map((it) => ({ time: v.scheduleMode === 'loose' ? '' : it.time, text: it.text.trim() })),
  }));

export type CreateEventInput = z.infer<typeof createEventSchema>;

/** Body trasy POST /api/admin/reviews/delete — masowe/pojedyncze usunięcie opinii. */
export const deleteReviewsSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(100),
});
export type DeleteReviewsInput = z.infer<typeof deleteReviewsSchema>;

export const reportReasons = ['spam', 'fraud', 'offensive', 'misleading', 'other'] as const;
export const reportContentTypes = ['offer', 'event', 'review'] as const;

export const createReportSchema = z.object({
  contentType: z.enum(reportContentTypes, { message: 'api.validation.report.contentType' }),
  contentId: z.number().int().positive({ message: 'api.validation.report.contentId' }),
  reason: z.enum(reportReasons, { message: 'api.validation.report.reason' }),
  comment: z.string().max(500, 'api.validation.report.commentMax').optional(),
});
export type CreateReportInput = z.infer<typeof createReportSchema>;

/** Body trasy POST /api/admin/reports/resolve — ręczne domknięcie grupy zgłoszeń. */
export const resolveReportsSchema = z.object({
  contentType: z.enum(reportContentTypes, { message: 'api.validation.report.contentType' }),
  contentId: z.number().int().positive({ message: 'api.validation.report.contentId' }),
  status: z.enum(['resolved', 'dismissed'], { message: 'api.validation.report.status' }),
});
export type ResolveReportsInput = z.infer<typeof resolveReportsSchema>;

export const broadcastAudiences = ['all', 'farmers', 'customers'] as const;

export const createBroadcastSchema = z.object({
  audience: z.enum(broadcastAudiences, { message: 'api.validation.broadcast.audience' }),
  subject: z.string().trim().min(1, 'api.validation.broadcast.subject').max(160, 'api.validation.broadcast.subjectMax'),
  body: z.string().trim().min(1, 'api.validation.broadcast.body').max(2000, 'api.validation.broadcast.bodyMax'),
});
export type CreateBroadcastInput = z.infer<typeof createBroadcastSchema>;

/** Token anonimowego uczestnika (uuid v4 z localStorage). */
export const attendTokenSchema = z.string().uuid({ message: 'api.validation.attend.token' });

/** Zwraca poprawny token albo null (gdy brak/niepoprawny). */
export const parseAttendToken = (v: unknown): string | null => {
  const r = attendTokenSchema.safeParse(v);
  return r.success ? r.data : null;
};
