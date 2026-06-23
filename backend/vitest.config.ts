import { defineConfig } from 'vitest/config';

// Testy backendu: czyste funkcje (unit) + testy integracyjne na bazie dev (prosto_z_pola_dev).
// Pliki *.test.ts współlokowane obok modułów (src/**/__test/).
// fileParallelism: false — wymuszamy sekwencyjne uruchamianie plików testowych,
// bo suity integracyjne współdzielą wiersze w bazie dev i przy równoległym
// uruchamianiu kasują sobie nawzajem dane (race condition).
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    fileParallelism: false,
  },
});
