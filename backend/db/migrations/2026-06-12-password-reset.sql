-- Migracja: reset hasła + przejście tokenów jednorazowych na USUWANIE wiersza.
-- Addytywna dla danych użytkowników; jedyne usunięcie to zbędna już kolumna consumed_at.
-- UWAGA: baza dev została zmigrowana wcześniej ad-hoc — ten plik jest źródłem prawdy
-- dla pozostałych środowisk (i reszty historii migracji).
SET NAMES utf8mb4;

-- 1) Tabela tokenów resetu hasła (jednorazowe, z wygaśnięciem).
--    Jednorazowość przez USUNIĘCIE wiersza po użyciu (nie soft-delete) — stąd brak consumed_at.
CREATE TABLE password_reset_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64)        NOT NULL,   -- SHA-256 (hex) z surowego tokenu
  expires_at  DATETIME        NOT NULL,
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_prt_token_hash (token_hash),
  KEY idx_prt_user (user_id),
  CONSTRAINT fk_prt_user FOREIGN KEY (user_id)
      REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2) Nowe akcje audytu dla resetu hasła.
ALTER TABLE audit_log
  MODIFY COLUMN action ENUM(
    'create','update','archive','restore','publish','hard_delete',
    'login','logout','register',
    'email_verify_sent','email_verified','email_verify_resent',
    'password_reset_requested','password_reset'
  ) NOT NULL;

-- 3) Tokeny weryfikacji e-maila też przeszły na usuwanie wiersza — kolumna consumed_at
--    (z migracji 2026-06-12-email-verification.sql) jest już zbędna.
ALTER TABLE email_verification_tokens
  DROP COLUMN consumed_at;
