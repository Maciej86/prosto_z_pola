import { defineConfig } from 'vitest/config';

// Testujemy tylko czyste funkcje (bez bazy/SMTP) — pliki *.test.ts obok modułów.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
});
