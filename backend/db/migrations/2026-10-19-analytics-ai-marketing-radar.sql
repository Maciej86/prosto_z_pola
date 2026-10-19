-- Migracja: tabele dołożone do schema.sql w commitach 13aa0fb + f08a700, których brakuje
-- w istniejących bazach (analityka first-party, modele AI, studio marketingowe, radar wydarzeń)
-- + brakujący indeks katalogu publicznego na offers.
-- Same nowe tabele i jeden indeks — nic nie jest usuwane ani zmieniane w istniejących danych.
-- Definicje tabel skopiowane 1:1 ze schema.sql. `IF NOT EXISTS` → ponowne uruchomienie nie wywali się.
SET NAMES utf8mb4;

-- ------------------------------------------------------------
--  ANALYTICS — first-party event tracking (frontend track()).
--  Privacy by design (no cookies):
--    • NO ip, NO raw user-agent, NO link to users (no user_id),
--    • visitor_hash = sha256(daily salt + ip + user-agent), cut to 16 hex;
--      the salt lives ONLY in the backend process memory (never in the DB,
--      binlog or backups) and is replaced when the day changes, so the same
--      person cannot be linked across days (unique visitors = per day),
--    • the HTTP access log does not record ip / user-agent for /api/analytics,
--    • raw events purged after ANALYTICS_RETENTION_DAYS (cron).
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS analytics_events (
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

-- ------------------------------------------------------------
--  AI MODELS — text-generation providers for the marketing tools
--  (studio, reply assistant, radar). Any OpenAI-compatible API
--  (Groq, Cloudflare Workers AI, Gemini, OpenRouter, Ollama,
--  Anthropic…). Tried in priority order; on error → next one.
--  The API key is stored ENCRYPTED (AES-256-GCM, env SECRETS_KEY)
--  and is never sent back to the browser (only the last 4 chars).
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_models (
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
CREATE TABLE IF NOT EXISTS ai_usage_log (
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
CREATE TABLE IF NOT EXISTS marketing_groups (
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

CREATE TABLE IF NOT EXISTS marketing_posts (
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
CREATE TABLE IF NOT EXISTS marketing_post_variants (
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
CREATE TABLE IF NOT EXISTS marketing_replies (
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
CREATE TABLE IF NOT EXISTS radar_sources (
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

CREATE TABLE IF NOT EXISTS radar_items (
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

-- ------------------------------------------------------------
--  OFFERS — indeks katalogu publicznego (był w schema.sql, brakował w bazie).
--  WHERE status='active' ORDER BY published_at DESC
-- ------------------------------------------------------------
--  MySQL 8 nie ma `ADD KEY IF NOT EXISTS` → warunek przez information_schema.
SET @has_idx := (SELECT COUNT(*) FROM information_schema.statistics
                 WHERE table_schema = DATABASE() AND table_name = 'offers'
                   AND index_name = 'idx_offers_published');
SET @sql := IF(@has_idx = 0,
  'ALTER TABLE offers ADD KEY idx_offers_published (status, published_at)',
  'DO 0');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
