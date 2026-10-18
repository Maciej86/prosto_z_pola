-- ============================================================
--  Prosto z Pola — database schema (MySQL 8+)
--  Engine: InnoDB · Charset: utf8mb4 (full Polish characters)
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ------------------------------------------------------------
--  USERS (farmers / customers / admin)
-- ------------------------------------------------------------
CREATE TABLE users (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email           VARCHAR(255)    NOT NULL,
  password_hash   VARCHAR(255)    NOT NULL,                     -- bcrypt / argon2
  role            ENUM('farmer','customer','admin') NOT NULL DEFAULT 'customer',
  display_name    VARCHAR(80)     NOT NULL,                     -- public nickname (NOT real name — GDPR minimisation)
  display_name_normalized VARCHAR(80) NOT NULL,                 -- znormalizowana forma (lowercase, bez znaków poza literami/cyframi) — pilnuje UNIKALNOŚCI nicku (anty-podszywanie)
  farm_name       VARCHAR(160)    NULL,                         -- farmers only
  avatar_url      VARCHAR(255)    NULL,                         -- zdjęcie profilowe (/upload/<id>/avatar-<uuid>.webp)
  bio             TEXT            NULL,                         -- opis „O gospodarstwie" (sanityzowany HTML)
  loc_lat         DECIMAL(9,6)    NULL,                         -- pole rolnika: szerokość
  loc_lng         DECIMAL(9,6)    NULL,                         -- pole rolnika: długość
  loc_address     VARCHAR(255)    NULL,                         -- adres tekstowy
  loc_directions  VARCHAR(255)    NULL,                         -- dojazd, np. „wjazd przy lipie"
  email_verified_at DATETIME      NULL,                         -- email verification (NULL = unverified; NOT the `verified` trust flag)
  blocked_at      DATETIME        NULL,                         -- NULL = aktywne; data = konto zablokowane przez admina
  announcements_read_at TIMESTAMP NULL,   -- ostatni odczyt zakładki „Ogłoszenia"
  verified        TINYINT(1)      NOT NULL DEFAULT 0,           -- MVP: manual admin flag (reserved), no NIP verification
  -- Community reputation (counters denormalised from `reviews`)
  thumbs_up       INT UNSIGNED    NOT NULL DEFAULT 0,
  thumbs_down     INT UNSIGNED    NOT NULL DEFAULT 0,
  created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_display_name_normalized (display_name_normalized),
  KEY idx_users_role (role),
  KEY idx_users_created (created_at)                            -- statystyki admina: trend rejestracji wg dnia
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  CATEGORIES
-- ------------------------------------------------------------
CREATE TABLE categories (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(80)  NOT NULL,
  slug        VARCHAR(80)  NOT NULL,
  icon        VARCHAR(16)  NULL,                                -- emoji, e.g. 🍎
  sort_order  SMALLINT     NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  UNITS (jednostki ceny — słownik, jak categories)
-- ------------------------------------------------------------
CREATE TABLE units (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(80)  NOT NULL,                           -- etykieta cenowa, np. „za pęczek"
  slug        VARCHAR(80)  NOT NULL,
  name_one    VARCHAR(80)  NOT NULL,                           -- mianownik dla 1 (1 pęczek)
  name_few    VARCHAR(80)  NOT NULL,                           -- mianownik dla 2–4 (2 pęczki)
  name_many   VARCHAR(80)  NOT NULL,                           -- mianownik dla 5+ (5 pęczków)
  is_package  TINYINT(1)   NOT NULL DEFAULT 0,                 -- 1 = „opakowanie" (wymaga package_unit + package_amount w ofercie)
  sort_order  SMALLINT     NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_units_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  OFFERS
--  Field location stored as columns on the offer
--  (a farmer's offers may sit on different fields).
-- ------------------------------------------------------------
CREATE TABLE offers (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  seller_id             BIGINT UNSIGNED NOT NULL,
  category_id           INT UNSIGNED    NOT NULL,

  title                 VARCHAR(160)    NOT NULL,
  description           TEXT            NULL,
  variety               VARCHAR(120)    NULL,

  -- Pricing per pickup method
  unit_id               INT UNSIGNED    NOT NULL,                -- FK → units (jednostka ceny)
  package_unit          ENUM('kg','piece') NULL,                 -- zawartość „opakowania"
  package_amount        DECIMAL(10,2)   NULL,                    -- ile kg/sztuk w opakowaniu
  pickup_crate          TINYINT(1)      NOT NULL DEFAULT 1,     -- "already in crates"
  price_crate           DECIMAL(10,2)   NULL,
  pickup_self_harvest   TINYINT(1)      NOT NULL DEFAULT 0,     -- "pick from the field"
  price_self_harvest    DECIMAL(10,2)   NULL,

  -- Availability
  quantity_available    DECIMAL(12,2)   NULL,                   -- in the offer's unit
  min_purchase          DECIMAL(12,2)   NULL,
  pesticide_free        TINYINT(1)      NOT NULL DEFAULT 0,
  duration_days         SMALLINT UNSIGNED NULL,                 -- 7/14/30 — wybór czasu trwania (do edycji i restartu zegara)

  -- Lifecycle: draft → scheduled → active → archived / finished
  status                ENUM('draft','scheduled','active','archived','finished')
                                        NOT NULL DEFAULT 'draft',
  publish_at            DATETIME        NULL,                   -- scheduled auto-publish time (node-cron)
  published_at          DATETIME        NULL,                   -- actual publish moment
  expires_at            DATETIME        NULL,                   -- published_at + duration_days; po tym cron archiwizuje
  archived_at           DATETIME        NULL,                   -- withdrawn (restorable)
  archived_reason       ENUM('manual','expired','sold_out') NULL, -- czemu trafiła do archiwum (manual = „Ukryj", reszta = auto)
  moderated_by          BIGINT UNSIGNED NULL,                    -- admin, który zablokował (NULL = niezamoderowane)
  moderated_prev_status ENUM('draft','scheduled','active','archived','finished') NULL, -- status sprzed ukrycia moderacyjnego (NULL = niezamoderowane)

  -- Lokalizacja oferty pochodzi DYNAMICZNIE z users.loc_* (bieżąca lokalizacja rolnika),
  -- dawne kolumny address/directions/lat/lng (+ indeks idx_offers_geo) usunięte jako martwe.

  created_at            TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  CONSTRAINT fk_offers_seller FOREIGN KEY (seller_id)
      REFERENCES users (id)      ON DELETE CASCADE,
  CONSTRAINT fk_offers_moderated_by FOREIGN KEY (moderated_by)
      REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_offers_category FOREIGN KEY (category_id)
      REFERENCES categories (id) ON DELETE RESTRICT,
  CONSTRAINT fk_offers_unit FOREIGN KEY (unit_id)
      REFERENCES units (id)      ON DELETE RESTRICT,
  KEY idx_offers_status (status),
  KEY idx_offers_seller (seller_id),
  KEY idx_offers_category (category_id),
  KEY idx_offers_publish (status, publish_at),                 -- for the node-cron query
  KEY idx_offers_expiry (status, expires_at),                  -- for the node-cron auto-close query
  KEY idx_offers_published (status, published_at),             -- public catalog: WHERE status='active' ORDER BY published_at DESC
  KEY idx_offers_created (created_at)                          -- statystyki admina: trend nowych ofert wg dnia
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  PHOTOS (offer images)
-- ------------------------------------------------------------
CREATE TABLE photos (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  offer_id    BIGINT UNSIGNED NOT NULL,
  url         VARCHAR(500)    NOT NULL,
  sort_order  SMALLINT        NOT NULL DEFAULT 0,
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_photos_offer FOREIGN KEY (offer_id)
      REFERENCES offers (id) ON DELETE CASCADE,
  KEY idx_photos_offer (offer_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  RESERVATIONS (loose reservation — customer with an account; QR confirmation)
--  The app does not handle sales — this only "earmarks" goods.
--  Customer shows a QR code, farmer scans it → status 'fulfilled'.
-- ------------------------------------------------------------
CREATE TABLE reservations (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  offer_id        BIGINT UNSIGNED NOT NULL,
  customer_id     BIGINT UNSIGNED NOT NULL,                     -- role = customer
  -- Ilości w jednostce oferty, rozbite na sposoby odbioru. Jedna rezerwacja może mieć
  -- część „w skrzynce" (gotowe) i część do samodzielnego zbioru. Co najmniej jedna > 0
  -- (pilnuje CHECK). NULL = dany sposób nie wchodzi w skład tej rezerwacji.
  qty_crate        DECIMAL(12,2)  NULL,                         -- odbiór gotowego (skrzynka)
  qty_self_harvest DECIMAL(12,2)  NULL,                         -- samodzielny zbiór z pola
  price_crate        DECIMAL(10,2) NULL,                        -- snapshot ceny jednostkowej (skrzynka) z chwili rezerwacji
  price_self_harvest DECIMAL(10,2) NULL,                        -- snapshot ceny jednostkowej (samozbiór) z chwili rezerwacji
  message         VARCHAR(500)    NULL,                         -- e.g. "I'll drop by Saturday morning"
  code            CHAR(12)        NOT NULL,                     -- QR code payload (unique)
  status          ENUM('pending','confirmed','rejected','cancelled','fulfilled')
                                  NOT NULL DEFAULT 'pending',
  created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_reservations_offer FOREIGN KEY (offer_id)
      REFERENCES offers (id)     ON DELETE CASCADE,
  CONSTRAINT fk_reservations_customer FOREIGN KEY (customer_id)
      REFERENCES users (id)      ON DELETE CASCADE,
  CONSTRAINT chk_reservations_qty CHECK (qty_crate IS NOT NULL OR qty_self_harvest IS NOT NULL),
  UNIQUE KEY uq_reservations_code (code),
  KEY idx_reservations_offer_created (offer_id, created_at),        -- farmer's incoming list (join offers→reservations), newest first
  KEY idx_reservations_customer_created (customer_id, created_at),  -- customer's own list, newest first
  KEY idx_reservations_status (status),
  KEY idx_reservations_created (created_at)                        -- statystyki admina: trend nowych rezerwacji wg dnia
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  CONVERSATIONS (prywatne czaty klient ↔ rolnik)
--  Jeden wątek na parę osób (UNIQUE). `farmer_id` = sprzedawca, do którego
--  pisano z jego oferty; `customer_id` = inicjator. Nieprzeczytane liczymy
--  porównując created_at wiadomości z *_last_read_at danej strony.
-- ------------------------------------------------------------
CREATE TABLE conversations (
  id                     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- NULL = strona usunęła konto. Rozmowa żyje dla drugiej (żyjącej) strony; gdy znikną
  -- obie, kasuje ją jawnie delete_account (patrz query/users/delete_account.ts).
  customer_id            BIGINT UNSIGNED NULL,
  farmer_id              BIGINT UNSIGNED NULL,
  last_message_at        DATETIME        NULL,
  customer_last_read_at  DATETIME        NULL,
  farmer_last_read_at    DATETIME        NULL,
  created_at             TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  -- SET NULL (nie CASCADE): usunięcie konta anonimizuje stronę, nie kasuje rozmowy drugiej osobie.
  CONSTRAINT fk_conversations_customer FOREIGN KEY (customer_id)
      REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_conversations_farmer FOREIGN KEY (farmer_id)
      REFERENCES users (id) ON DELETE SET NULL,
  -- Brak CHECK (customer_id <> farmer_id): MySQL nie pozwala łączyć kolumny w CHECK z FK
  -- ON DELETE SET NULL (błąd 3823). „Nie pisz do siebie" pilnuje aplikacja (send_message).
  UNIQUE KEY uq_conversations_pair (customer_id, farmer_id),
  KEY idx_conversations_customer (customer_id, last_message_at),
  KEY idx_conversations_farmer (farmer_id, last_message_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  MESSAGES (pojedyncze wiadomości w czacie; czysty tekst do 2000 znaków)
--  Wzmianki ofert trzymamy w treści jako token [[offer:ID]] — przy odczycie
--  zamieniane na link z aktualnym tytułem oferty.
-- ------------------------------------------------------------
CREATE TABLE messages (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  conversation_id BIGINT UNSIGNED NOT NULL,
  sender_id       BIGINT UNSIGNED NULL,        -- NULL = nadawca usunął konto (tombstone: body czyszczone na '')
  body            VARCHAR(2100)   NOT NULL,    -- czysty tekst do 2000 znaków + miejsce na token wzmianki [[offer:ID]]
  created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id)
      REFERENCES conversations (id) ON DELETE CASCADE,
  -- SET NULL (nie CASCADE): wiadomość zostaje drugiej stronie; treść czyści delete_account (RODO).
  CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id)
      REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_messages_conversation_created (conversation_id, created_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  ADMIN CONVERSATIONS (Rozmowy z administracją — moduł 2A)
--  Druga strona = administracja (instytucja, bez kolumny). Jeden wątek na użytkownika.
-- ------------------------------------------------------------
CREATE TABLE admin_conversations (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id            BIGINT UNSIGNED NOT NULL,
  last_message_at    DATETIME        NULL,
  user_last_read_at  DATETIME        NULL,        -- nieprzeczytane u użytkownika
  admin_last_read_at DATETIME        NULL,        -- nieprzeczytane po stronie administracji (WSPÓLNE dla adminów)
  created_at         TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  -- CASCADE: usunięcie konta kasuje wątek z administracją (instytucja nie „przechowuje" rozmowy).
  CONSTRAINT fk_admin_conv_user FOREIGN KEY (user_id)
      REFERENCES users (id) ON DELETE CASCADE,
  UNIQUE KEY uq_admin_conv_user (user_id),
  KEY idx_admin_conv_last (last_message_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE admin_messages (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_conversation_id BIGINT UNSIGNED NOT NULL,
  from_admin            TINYINT(1)      NOT NULL,   -- 1 = od administracji, 0 = od użytkownika
  sender_admin_id       BIGINT UNSIGNED NULL,       -- który admin pisał (NULL: wiadomość usera / usunięty admin)
  body                  VARCHAR(2100)   NOT NULL,
  created_at            TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_admin_msg_conv FOREIGN KEY (admin_conversation_id)
      REFERENCES admin_conversations (id) ON DELETE CASCADE,
  CONSTRAINT fk_admin_msg_sender FOREIGN KEY (sender_admin_id)
      REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_admin_msg_conv_created (admin_conversation_id, created_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  BROADCASTS (wiadomości systemowe — Punkt 3)
--  Jednokierunkowe ogłoszenia admina do grup ról. Dostarczane przez
--  dopasowanie przy odczycie (rola↔audience + created_at >= users.created_at).
--  BEZ fan-outu i bez tabeli odbiorców.
-- ------------------------------------------------------------
CREATE TABLE broadcasts (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  audience    ENUM('all','farmers','customers') NOT NULL,
  subject     VARCHAR(160)    NOT NULL,
  body        VARCHAR(2000)   NOT NULL,
  created_by  BIGINT UNSIGNED NULL,                       -- admin-autor; NULL = konto usunięte
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_broadcasts_author FOREIGN KEY (created_by)
      REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_broadcasts_created (created_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  REVIEWS (community reputation: thumbs up / down + comment)
--  Warns against scammers. Requires an account. One review per
--  (author, farmer) pair — editable, not spammable.
-- ------------------------------------------------------------
CREATE TABLE reviews (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  farmer_id     BIGINT UNSIGNED NOT NULL,                       -- the rated user
  author_id     BIGINT UNSIGNED NULL,                           -- NULL = autor usunął konto (kciuk zostaje, comment czyszczony)
  rating        ENUM('up','down') NOT NULL,
  comment       VARCHAR(500)    NULL,
  moderated_by  BIGINT UNSIGNED NULL,                            -- atrybucja: kto ukrył (lock trzyma moderated_at)
  moderated_at  TIMESTAMP       NULL,                            -- NOT NULL = opinia ukryta (nośnik stanu); moderated_by = tylko atrybucja
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  -- farmer CASCADE: gdy znika oceniany rolnik, opinie o nim też znikają.
  CONSTRAINT fk_reviews_farmer FOREIGN KEY (farmer_id)
      REFERENCES users (id) ON DELETE CASCADE,
  -- author SET NULL: ocena (kciuk) przeżywa usunięcie autora; comment czyści delete_account.
  CONSTRAINT fk_reviews_author FOREIGN KEY (author_id)
      REFERENCES users (id) ON DELETE SET NULL,
  -- moderated_by SET NULL: usunięcie konta admina zeruje atrybucję, ale moderated_at zostaje → opinia DALEJ ukryta.
  CONSTRAINT fk_reviews_moderated_by FOREIGN KEY (moderated_by)
      REFERENCES users (id) ON DELETE SET NULL,
  -- Brak CHECK (author_id <> farmer_id): MySQL nie pozwala łączyć kolumny w CHECK z FK
  -- ON DELETE SET NULL (błąd 3823). „Nie oceniaj siebie" pilnuje aplikacja (upsert_review).
  UNIQUE KEY uq_reviews_pair (author_id, farmer_id),
  KEY idx_reviews_farmer_updated (farmer_id, updated_at)          -- list reviews about a farmer, newest first
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  REPORTS (zgłoszenia treści przez użytkowników — moduł 2B2)
--  Polimorficzne (offer/event/review). Reakcja admina reużywa moderacji C/B1.
-- ------------------------------------------------------------
CREATE TABLE reports (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reporter_id   BIGINT UNSIGNED NULL,                            -- NULL = zgłaszający usunął konto (zgłoszenie zostaje)
  content_type  ENUM('offer','event','review') NOT NULL,
  content_id    BIGINT UNSIGNED NOT NULL,                        -- polimorficzne, BEZ FK
  reason        ENUM('spam','fraud','offensive','misleading','other') NOT NULL,
  comment       VARCHAR(500)    NULL,
  status        ENUM('open','resolved','dismissed') NOT NULL DEFAULT 'open',
  resolved_by   BIGINT UNSIGNED NULL,                            -- admin, który domknął
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at   TIMESTAMP       NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_reports_reporter FOREIGN KEY (reporter_id)
      REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_reports_resolver FOREIGN KEY (resolved_by)
      REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_reports_content (content_type, content_id, status),
  KEY idx_reports_status_created (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  EVENTS (wydarzenia organizowane przez rolnika: dzień otwarty, zbiory, targ)
--  Harmonogram trzymamy jako JSON (max 10 pozycji, bez pustych) — zawsze czytany
--  i zapisywany w całości z wydarzeniem, brak zapytań „po pozycjach". Lokalizacji
--  i statusu w MVP nie ma (przeszłe/nadchodzące wynika z event_date). Jedno zdjęcie
--  okładki trzymamy bezpośrednio w cover_url (nie osobna tabela).
-- ------------------------------------------------------------
CREATE TABLE events (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  organizer_id  BIGINT UNSIGNED NOT NULL,                    -- rolnik-organizator
  title         VARCHAR(120)    NOT NULL,
  description   TEXT            NULL,                         -- sanityzowany HTML (jak offers)
  cover_url     VARCHAR(500)    NULL,                         -- jedno zdjęcie (photos[0])
  event_date    DATE            NOT NULL,
  time_from     TIME            NULL,
  time_to       TIME            NULL,
  schedule_mode ENUM('timed','loose') NOT NULL DEFAULT 'timed',
  schedule      JSON            NOT NULL,                     -- [] lub [{time,text}, …] (max 10, bez pustych)
  hidden_at     TIMESTAMP NULL DEFAULT NULL,                   -- NULL=widoczne; data=ukryte („Ukryj")
  moderated_by  BIGINT UNSIGNED NULL,                            -- admin, który zablokował (NULL = niezamoderowane)
  moderated_prev_hidden TINYINT(1) NULL,                          -- czy było ukryte przez rolnika przed moderacją (NULL=niezamoderowane)
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_events_organizer FOREIGN KEY (organizer_id)
      REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_events_moderated_by FOREIGN KEY (moderated_by)
      REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_events_organizer_date (organizer_id, event_date),      -- lista „Organizuję" rolnika, wg daty
  KEY idx_events_created (created_at)                            -- statystyki admina: trend nowych wydarzeń wg dnia
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  EVENT ATTENDEES (Uczestnictwo w wydarzeniach — „Biorę udział")
--  Zalogowany → user_id; anonim → anon_token (uuid z localStorage).
--  Dokładnie jedno z (user_id, anon_token) jest wypełnione (pilnuje aplikacja).
-- ------------------------------------------------------------
CREATE TABLE event_attendees (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_id    BIGINT UNSIGNED NOT NULL,
  user_id     BIGINT UNSIGNED NULL,            -- zalogowany uczestnik (NULL = anonim)
  anon_token  CHAR(36)        NULL,            -- uuid v4 z localStorage (NULL = zalogowany)
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_attendees_event FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
  CONSTRAINT fk_attendees_user  FOREIGN KEY (user_id)  REFERENCES users  (id) ON DELETE CASCADE,
  -- MySQL: wiele NULL w UNIQUE = wartości różne, więc każdy unikat pilnuje „raz" tylko w swoim wariancie.
  UNIQUE KEY uq_attendees_user  (event_id, user_id),
  UNIQUE KEY uq_attendees_token (event_id, anon_token),
  KEY idx_attendees_event_created (event_id, created_at)  -- „ostatnich 5" + COUNT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  REFRESH TOKENS (JWT — refresh; access token kept in frontend memory)
--  We store the token HASH, not the raw token.
-- ------------------------------------------------------------
CREATE TABLE refresh_tokens (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       BIGINT UNSIGNED NOT NULL,
  token_hash    VARCHAR(255)    NOT NULL,
  expires_at    DATETIME        NOT NULL,
  revoked       TINYINT(1)      NOT NULL DEFAULT 0,
  ip            VARCHAR(45)     NULL,
  user_agent    VARCHAR(255)    NULL,
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_refresh_user FOREIGN KEY (user_id)
      REFERENCES users (id) ON DELETE CASCADE,
  UNIQUE KEY uq_refresh_token (token_hash),
  KEY idx_refresh_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  EMAIL VERIFICATION TOKENS (jednorazowe tokeny weryfikacyjne; wygasają po TTL)
-- ------------------------------------------------------------
-- Token jest jednorazowy przez USUNIĘCIE wiersza po użyciu (nie soft-delete) —
-- istnienie wiersza = token aktywny; brak = nieznany/zużyty. Zdarzenia w audit_log.
CREATE TABLE email_verification_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64)        NOT NULL,   -- SHA-256 (hex) z surowego tokenu
  expires_at  DATETIME        NOT NULL,
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_evt_token_hash (token_hash),
  KEY idx_evt_user (user_id),
  CONSTRAINT fk_evt_user FOREIGN KEY (user_id)
      REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  PASSWORD RESET TOKENS (jednorazowe tokeny resetu hasła; wygasają po TTL)
--  Wzorzec jak email_verification_tokens. Surowy token tylko w linku w mailu,
--  w bazie wyłącznie hash SHA-256.
-- ------------------------------------------------------------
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

-- ------------------------------------------------------------
--  AUDIT LOG — who, where, when, what
--  Universal across all entities. MUST survive a hard delete of
--  the record, therefore:
--    • no cascading FK to the entity (entity_type + entity_id),
--    • user_id ON DELETE SET NULL + denormalised email,
--    • data snapshot in JSON (data_before / data_after).
-- ------------------------------------------------------------
CREATE TABLE audit_log (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       BIGINT UNSIGNED NULL,                           -- who performed it
  user_email    VARCHAR(255)    NULL,                           -- kept after account deletion
  action        ENUM('create','update','archive','restore',
                     'publish','hard_delete','login',
                     'logout','register',
                     'email_verify_sent','email_verified','email_verify_resent',
                     'password_reset_requested','password_reset','password_change','account_delete',
                     'block_user','unblock_user','promote_to_admin','demote_from_admin','admin_message',
                     'moderate_hide','moderate_restore','admin_edit','broadcast') NOT NULL,
  entity_type   VARCHAR(40)     NOT NULL,                       -- 'offer','user','photo'...
  entity_id     BIGINT UNSIGNED NULL,
  data_before   JSON            NULL,
  data_after    JSON            NULL,
  ip            VARCHAR(45)     NULL,
  user_agent    VARCHAR(255)    NULL,
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id)
      REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_audit_entity (entity_type, entity_id),
  KEY idx_audit_user (user_id),
  KEY idx_audit_action (action),
  KEY idx_audit_time (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  ANALYTICS — first-party event tracking (frontend track()).
--  Privacy by design (no cookies, no consent banner needed):
--    • NO ip, NO raw user-agent, NO link to users (no user_id),
--    • visitor_hash = sha256(daily salt + ip + user-agent), cut to 16 hex;
--      the salt is rotated daily and the old one deleted, so the same
--      person cannot be linked across days (unique visitors = per day),
--    • raw events purged after ANALYTICS_RETENTION_DAYS (cron).
-- ------------------------------------------------------------
CREATE TABLE analytics_events (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event          VARCHAR(40)     NOT NULL,                       -- 'lp_view','lp_cta_click',...
  path           VARCHAR(255)    NOT NULL,                       -- pathname, no query string
  props          JSON            NULL,                           -- whitelisted, flat key → scalar
  utm_source     VARCHAR(80)     NULL,
  utm_medium     VARCHAR(80)     NULL,
  utm_campaign   VARCHAR(80)     NULL,
  referrer_host  VARCHAR(120)    NULL,                           -- external referrer, host only
  device         ENUM('mobile','tablet','desktop') NOT NULL DEFAULT 'desktop',
  visitor_hash   CHAR(16)        NOT NULL,
  created_at     TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ae_time (created_at),
  KEY idx_ae_event_time (event, created_at),
  KEY idx_ae_campaign_time (utm_campaign, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One random salt per day for visitor_hash; yesterday's salt is deleted by cron.
CREATE TABLE analytics_salts (
  day   DATE     NOT NULL,
  salt  CHAR(64) NOT NULL,
  PRIMARY KEY (day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  AI MODELS — text-generation providers for the marketing tools
--  (studio, reply assistant, radar). Any OpenAI-compatible API
--  (Groq, Cloudflare Workers AI, Gemini, OpenRouter, Ollama,
--  Anthropic…). Tried in priority order; on error → next one.
--  The API key is stored ENCRYPTED (AES-256-GCM, env SECRETS_KEY)
--  and is never sent back to the browser (only the last 4 chars).
-- ------------------------------------------------------------
CREATE TABLE ai_models (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  label          VARCHAR(80)     NOT NULL,
  provider       ENUM('groq','cloudflare','gemini','openrouter','ollama','anthropic','custom') NOT NULL,
  base_url       VARCHAR(255)    NOT NULL,                       -- e.g. https://api.groq.com/openai/v1
  model          VARCHAR(120)    NOT NULL,
  api_key_enc    TEXT            NULL,                           -- NULL = no key (e.g. local Ollama)
  api_key_last4  CHAR(4)         NULL,
  priority       INT             NOT NULL DEFAULT 100,           -- lower = tried first
  enabled        TINYINT(1)      NOT NULL DEFAULT 1,
  last_ok_at     TIMESTAMP       NULL,
  last_error     VARCHAR(255)    NULL,
  last_error_at  TIMESTAMP       NULL,
  created_at     TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_ai_models_priority (enabled, priority)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per generation attempt — to watch free-tier limits and errors.
CREATE TABLE ai_usage_log (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  model_id           BIGINT UNSIGNED NULL,
  purpose            VARCHAR(40)     NOT NULL,                   -- 'post','reply','radar','test'
  ok                 TINYINT(1)      NOT NULL,
  latency_ms         INT UNSIGNED    NOT NULL DEFAULT 0,
  prompt_tokens      INT UNSIGNED    NULL,
  completion_tokens  INT UNSIGNED    NULL,
  error              VARCHAR(255)    NULL,
  created_at         TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_ai_usage_model FOREIGN KEY (model_id)
      REFERENCES ai_models (id) ON DELETE SET NULL,
  KEY idx_ai_usage_model_time (model_id, created_at),
  KEY idx_ai_usage_time (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  MARKETING STUDIO — posts for social channels, drafted (also by
--  AI), checked against the brand/compliance rules, approved by an
--  admin and then published (stage 1: copy & mark as published;
--  stage 2: publishing through the platforms' APIs).
-- ------------------------------------------------------------

-- Facebook groups we take part in (no API — the list is ours).
CREATE TABLE marketing_groups (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name            VARCHAR(160)    NOT NULL,
  url             VARCHAR(255)    NOT NULL,
  audience        ENUM('sellers','buyers','gardens','mixed') NOT NULL DEFAULT 'mixed',
  admin_ok        TINYINT(1)      NOT NULL DEFAULT 0,             -- group admin agreed to our posts
  note            VARCHAR(500)    NULL,                           -- group rules, contact to admin…
  last_posted_at  TIMESTAMP       NULL,                           -- plan rule: max 1 post / month / group
  created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE marketing_posts (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title          VARCHAR(160)    NOT NULL,                        -- internal name
  brief          TEXT            NOT NULL,                        -- what the post is about (facts!)
  link_path      VARCHAR(255)    NULL,                            -- our page, e.g. /sprzedawaj?dla=ogrodek
  utm_campaign   VARCHAR(80)     NULL,
  status         ENUM('draft','review','approved','published','archived') NOT NULL DEFAULT 'draft',
  planned_for    DATE            NULL,
  radar_item_id  BIGINT UNSIGNED NULL,                            -- created from the events radar
  created_by     BIGINT UNSIGNED NULL,
  approved_by    BIGINT UNSIGNED NULL,
  approved_at    TIMESTAMP       NULL,
  created_at     TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_mposts_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_mposts_approved_by FOREIGN KEY (approved_by) REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_mposts_status (status, planned_for)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One text per channel of a post.
CREATE TABLE marketing_post_variants (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  post_id         BIGINT UNSIGNED NOT NULL,
  channel         ENUM('facebook_page','instagram','linkedin','x','facebook_group') NOT NULL,
  body            TEXT            NOT NULL,
  ai_model_label  VARCHAR(80)     NULL,                           -- which model wrote it (NULL = by hand)
  group_id        BIGINT UNSIGNED NULL,                           -- for 'facebook_group'
  published_at    TIMESTAMP       NULL,
  published_url   VARCHAR(255)    NULL,
  updated_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_mvariants_post_channel (post_id, channel),
  CONSTRAINT fk_mvariants_post FOREIGN KEY (post_id) REFERENCES marketing_posts (id) ON DELETE CASCADE,
  CONSTRAINT fk_mvariants_group FOREIGN KEY (group_id) REFERENCES marketing_groups (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Replies we wrote in groups (history). The original post is NOT stored
-- (it is someone else's content / personal data) — only its link.
CREATE TABLE marketing_replies (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  group_id    BIGINT UNSIGNED NULL,
  post_url    VARCHAR(500)    NULL,
  reply       TEXT            NOT NULL,
  created_by  BIGINT UNSIGNED NULL,
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_mreplies_group FOREIGN KEY (group_id) REFERENCES marketing_groups (id) ON DELETE SET NULL,
  CONSTRAINT fk_mreplies_user FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_mreplies_time (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
--  EVENTS RADAR — local events from public web sources (RSS and
--  event-calendar pages of portals, municipalities, WODR, LGD),
--  fetched once a day; AI extracts title/date/place. Only facts
--  and a link are stored (no copying of articles).
-- ------------------------------------------------------------
CREATE TABLE radar_sources (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name             VARCHAR(120)    NOT NULL,
  url              VARCHAR(255)    NOT NULL,
  kind             ENUM('rss','page') NOT NULL,
  enabled          TINYINT(1)      NOT NULL DEFAULT 1,
  last_fetched_at  TIMESTAMP       NULL,
  last_status      ENUM('ok','error','blocked') NULL,             -- blocked = robots.txt disallows
  last_error       VARCHAR(255)    NULL,
  last_found       INT UNSIGNED    NULL,                          -- new items in the last fetch
  created_at       TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE radar_items (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  source_id   BIGINT UNSIGNED NOT NULL,
  title       VARCHAR(255)    NOT NULL,
  url         VARCHAR(500)    NULL,
  event_date  DATE            NULL,
  place       VARCHAR(160)    NULL,
  summary     VARCHAR(500)    NULL,
  status      ENUM('new','relevant','dismissed','used') NOT NULL DEFAULT 'new',
  dedupe_hash CHAR(64)        NOT NULL,                            -- sha256(source|url|title|date)
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_radar_dedupe (dedupe_hash),
  CONSTRAINT fk_radar_items_source FOREIGN KEY (source_id) REFERENCES radar_sources (id) ON DELETE CASCADE,
  KEY idx_radar_items_status_date (status, event_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------
--  SEED: starter categories (names stay in Polish — user-facing content)
-- ------------------------------------------------------------
INSERT INTO categories (name, slug, icon, sort_order) VALUES
  ('Owoce',   'owoce',   '🍎', 10),
  ('Warzywa', 'warzywa', '🥕', 20),
  ('Zboża',   'zboza',   '🌾', 30),
  ('Kwiaty',  'kwiaty',  '🌷', 40),
  ('Jajka',   'jajka',   '🥚', 50),
  ('Miód',    'miod',    '🍯', 60),
  ('Dżemy',   'dzemy',   '🥫', 70),
  ('Nabiał',  'nabial',  '🧀', 80),
  ('Inne',    'inne',    '🧺', 99);

INSERT INTO units (name, slug, name_one, name_few, name_many, is_package, sort_order) VALUES
  ('za kilogram',  'kg',      'kilogram',   'kilogramy',  'kilogramów', 0, 10),
  ('za sztukę',    'piece',   'sztuka',     'sztuki',     'sztuk',      0, 20),
  ('za pęczek',    'bunch',   'pęczek',     'pęczki',     'pęczków',    0, 30),
  ('za opakowanie','package', 'opakowanie', 'opakowania', 'opakowań',   1, 40);
