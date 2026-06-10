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
} as const;

export const isDev = env.nodeEnv === 'development';
