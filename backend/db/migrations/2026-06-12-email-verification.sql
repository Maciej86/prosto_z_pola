-- Migracja: weryfikacja adresu e-mail przy rejestracji (addytywna, bez utraty danych).
SET NAMES utf8mb4;

-- 1) Stan weryfikacji adresu na koncie (NULL = niezweryfikowany).
--    UWAGA: to NIE jest istniejąca kolumna `verified` (tamta = zaufanie/reputacja).
ALTER TABLE users
  ADD COLUMN email_verified_at DATETIME NULL AFTER farm_name;

-- 2) Tabela tokenów weryfikacyjnych (jednorazowe, z wygaśnięciem).
CREATE TABLE email_verification_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64)        NOT NULL,   -- SHA-256 (hex) z surowego tokenu
  expires_at  DATETIME        NOT NULL,
  consumed_at DATETIME        NULL,        -- moment użycia (jednorazowość)
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_evt_token_hash (token_hash),
  KEY idx_evt_user (user_id),
  CONSTRAINT fk_evt_user FOREIGN KEY (user_id)
      REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3) Nowe akcje audytu.
ALTER TABLE audit_log
  MODIFY COLUMN action ENUM(
    'create','update','archive','restore','publish','hard_delete',
    'login','logout','register',
    'email_verify_sent','email_verified','email_verify_resent'
  ) NOT NULL;
