import 'dotenv/config';

/** Zwraca wymaganą zmienną środowiskową albo rzuca czytelnym błędem. */
function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`Brak wymaganej zmiennej środowiskowej: ${name} (uzupełnij plik .env)`);
  }
  return value;
}

/** Zwraca zmienną opcjonalną albo wartość domyślną. */
function optional(name: string, fallback: string): string {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

/**
 * Dodatnia liczba całkowita ze zmiennej (np. dni). Zła wartość = błąd przy starcie,
 * a nie ciche „INTERVAL NaN DAY” w nocnym zadaniu.
 */
function positiveInt(name: string, fallback: number): number {
  const raw = optional(name, String(fallback));
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`Zmienna ${name} musi być dodatnią liczbą całkowitą (jest: "${raw}")`);
  }
  return n;
}

export const env = {
  nodeEnv: optional('NODE_ENV', 'development'),
  port: Number(optional('PORT', '4000')),
  db: {
    host: required('MYSQL_HOST'),
    port: Number(optional('MYSQL_PORT', '3306')),
    user: required('MYSQL_USER'),
    password: required('MYSQL_PASSWORD'),
    database: required('MYSQL_DATABASE'),
  },
  // Katalog na pliki logów winstona (podfoldery access/error/combined).
  logDir: optional('LOG_DIR', 'logs'),
  // Katalog na zdjęcia ofert (serwowany statycznie pod /upload).
  uploadDir: optional('UPLOAD_DIR', 'upload'),
  // Koszt bcrypta (liczba rund). Wyżej = bezpieczniej, ale wolniej. 12 to rozsądny domyślny.
  bcryptRounds: Number(optional('BCRYPT_ROUNDS', '12')),
  // Poczta wychodząca (SMTP). Lokalnie Mailpit, na prod Mailgun — zmienia się tylko .env.
  mail: {
    host: optional('SMTP_HOST', 'localhost'),
    port: Number(optional('SMTP_PORT', '1030')),
    // Puste = transport bez logowania (Mailpit). Na prod ustaw dane Mailguna.
    user: optional('SMTP_USER', ''),
    pass: optional('SMTP_PASS', ''),
    // TLS od pierwszego bajtu (zwykle port 465). Mailpit: false.
    secure: optional('SMTP_SECURE', 'false') === 'true',
    from: optional('MAIL_FROM', 'Prosto z Pola <no-reply@prostozpola.pl>'),
  },
  // Adres frontu — baza do budowy linku weryfikacyjnego.
  app: {
    url: optional('APP_URL', 'http://localhost:5175'),
  },
  // Ważność linku weryfikacyjnego (godziny).
  emailVerifyTtlHours: Number(optional('EMAIL_VERIFY_TTL_HOURS', '24')),
  // Ważność linku do resetu hasła (godziny).
  passwordResetTtlHours: Number(optional('PASSWORD_RESET_TTL_HOURS', '24')),
  // Logowanie / JWT.
  auth: {
    // Sekret podpisu access tokenu. Wymagany — bez niego nie ruszamy serwera.
    accessSecret: required('JWT_ACCESS_SECRET'),
    // Ważność access tokenu (format `jsonwebtoken`, np. '15m', '1h').
    accessTtl: optional('JWT_ACCESS_TTL', '15m'),
    // Ważność refresh tokenu w dniach (ciasteczko httpOnly).
    refreshTtlDays: Number(optional('REFRESH_TTL_DAYS', '7')),
    // Ciasteczko refresh wysyłane tylko po HTTPS (prod = true).
    cookieSecure: optional('COOKIE_SECURE', 'false') === 'true',
    // SameSite ciasteczka refresh: 'strict' (domyślnie, gdy front i API są
    // same-site) | 'lax' | 'none'. Przy wdrożeniu cross-site (front i API na
    // różnych domenach) ustaw 'none' — inaczej przeglądarka nie wyśle ciasteczka.
    // 'none' WYMAGA Secure=true (HTTPS).
    cookieSameSite: optional('COOKIE_SAMESITE', 'strict') as 'strict' | 'lax' | 'none',
  },
  // Analityka zdarzeń (first-party, bez ciasteczek). Surowe zdarzenia kasujemy po N dniach.
  analytics: {
    retentionDays: positiveInt('ANALYTICS_RETENTION_DAYS', 400),
  },
  // Klucz do szyfrowania sekretów w bazie (klucze API modeli AI) — 64 znaki hex (32 bajty).
  // Bez niego moduł „Modele AI” nie zapisze klucza (reszta aplikacji działa).
  secretsKey: optional('SECRETS_KEY', ''),
  // Nazwa marki w tekstach generowanych przez AI (rebranding = zmiana tej wartości).
  brandName: optional('BRAND_NAME', 'Prosto z Pola'),
  // Za reverse proxy (nginx na produkcji) ustaw `true`: Express weźmie IP klienta z nagłówka
  // X-Forwarded-For zamiast IP proxy. Bez tego wszyscy odwiedzający mają to samo IP
  // (analityka zlewa ich w jednego, a audit log zapisuje adres proxy).
  trustProxy: optional('TRUST_PROXY', 'false') === 'true',
  // Dozwolone originy frontu dla CORS (po przecinku). Domyślnie = adres frontu.
  corsOrigins: optional('CORS_ORIGINS', optional('APP_URL', 'http://localhost:5175'))
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
} as const;

export const isDev = env.nodeEnv === 'development';
