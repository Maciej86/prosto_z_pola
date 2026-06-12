-- Migracja: jednostki ceny jako tabela (jak kategorie) + rozdzielenie od sposobu odbioru.
-- Tabela offers jest pusta (brak ofert) → zmiana kolumn bezpieczna.
SET NAMES utf8mb4;

-- 1) Słownik jednostek. is_package=1 tylko dla „opakowania" (wymaga doszczegółowienia).
CREATE TABLE units (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(80)  NOT NULL,              -- etykieta UI, np. „za kilogram"
  slug        VARCHAR(80)  NOT NULL,              -- 'kg' | 'piece' | 'bunch' | 'package'
  is_package  TINYINT(1)   NOT NULL DEFAULT 0,
  sort_order  SMALLINT     NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_units_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO units (name, slug, is_package, sort_order) VALUES
  ('za kilogram',  'kg',      0, 10),
  ('za sztukę',    'piece',   0, 20),
  ('za pęczek',    'bunch',   0, 30),
  ('za opakowanie','package', 1, 40);

-- 2) offers: zamiana ENUM `unit` na FK + pola opakowania.
ALTER TABLE offers
  DROP COLUMN unit,
  ADD COLUMN unit_id       INT UNSIGNED NOT NULL AFTER variety,
  ADD COLUMN package_unit  ENUM('kg','piece') NULL AFTER unit_id,
  ADD COLUMN package_amount DECIMAL(10,2)     NULL AFTER package_unit,
  ADD CONSTRAINT fk_offers_unit FOREIGN KEY (unit_id)
      REFERENCES units (id) ON DELETE RESTRICT;
