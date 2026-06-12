-- Migracja: unikalna nazwa wyświetlana (anty-podszywanie).
-- Dokłada znormalizowaną formę nicku + UNIQUE, tak jak na adresie e-mail.
-- Addytywna, ale UWAGA: jeśli w istniejących danych są już DWA konta, których
-- nicki normalizują się do tej samej formy, krok (3) się nie powiedzie —
-- wtedy najpierw ręcznie zmień jeden z nich.
SET NAMES utf8mb4;

-- 1) Kolumna na razie NULL, żeby dało się ją dodać do istniejących wierszy.
ALTER TABLE users
  ADD COLUMN display_name_normalized VARCHAR(80) NULL AFTER display_name;

-- 2) Backfill: ta sama reguła co w aplikacji (normalizeDisplayName) —
--    małe litery + usunięcie wszystkiego poza literami (\p{L}) i cyframi (\p{N}).
--    MySQL 8 używa silnika ICU, więc \p{L}/\p{N} obejmują polskie znaki.
UPDATE users
   SET display_name_normalized = LOWER(REGEXP_REPLACE(display_name, '[^\\p{L}\\p{N}]', ''));

-- 3) Teraz wymuszamy NOT NULL + UNIQUE (baza staje się strażnikiem unikalności).
ALTER TABLE users
  MODIFY COLUMN display_name_normalized VARCHAR(80) NOT NULL,
  ADD UNIQUE KEY uq_users_display_name_normalized (display_name_normalized);
