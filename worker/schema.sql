-- push.az D1 schema (s autentifikatsiey)

-- Pol'zovateli
CREATE TABLE IF NOT EXISTS users (
  id            TEXT    PRIMARY KEY,            -- random ULID/UUID
  display_name  TEXT,                           -- chelovecheskoye imya, opcional'no
  created_at    INTEGER NOT NULL,
  last_login_at INTEGER NOT NULL,
  lang              TEXT    NOT NULL DEFAULT 'ru',   -- predpochtitel'nyy yazyk: ru | az | en
  news_categories  TEXT    NOT NULL DEFAULT '[]',   -- JSON: massiv kategorij (tech, science, …)
  namaz_enabled     INTEGER NOT NULL DEFAULT 0,     -- pushi vremeni namaza (shiitskoe / jafari)
  namaz_lat         REAL,
  namaz_lng         REAL,
  namaz_city        TEXT,
  namaz_timezone    TEXT,
  namaz_prayers     TEXT    NOT NULL DEFAULT '["fajr","dhuhr","asr","maghrib","isha","midnight"]',
  namaz_lead_min    INTEGER NOT NULL DEFAULT 10,    -- za skolko minut do namaza slat' push
  namaz_fajr_pre1h  INTEGER NOT NULL DEFAULT 1,     -- push za 1 chas do fadjra
  asma_enabled      INTEGER NOT NULL DEFAULT 0      -- ezhednevnoe imya Allakha (99)
);

-- WebAuthn credentials (passkeys)
CREATE TABLE IF NOT EXISTS credentials (
  id                TEXT    PRIMARY KEY,        -- credential.id (base64url)
  user_id           TEXT    NOT NULL,
  public_key        TEXT    NOT NULL,           -- base64 public key
  counter           INTEGER NOT NULL DEFAULT 0, -- WebAuthn signature counter
  transports        TEXT,                       -- json array: usb, ble, internal, hybrid
  device_name       TEXT,                       -- "iPhone Face ID", "MacBook Touch ID"
  created_at        INTEGER NOT NULL,
  last_used_at      INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_credentials_user ON credentials(user_id);

-- Sessii (Bearer tokens)
CREATE TABLE IF NOT EXISTS sessions (
  id          TEXT    PRIMARY KEY,              -- random 32-byte hex token
  user_id     TEXT    NOT NULL,
  device_id   TEXT,                             -- s kakogo ustroystva voshli
  user_agent  TEXT,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,                 -- 90 dney po umolchaniyu
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

-- WebAuthn challenges (vremennoye xranilishche dlya begin/finish)
CREATE TABLE IF NOT EXISTS auth_challenges (
  id          TEXT    PRIMARY KEY,              -- random
  challenge   TEXT    NOT NULL,                 -- base64 challenge
  type        TEXT    NOT NULL,                 -- 'registration' | 'authentication'
  user_id     TEXT,                             -- for registration / known user auth
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL                  -- 5 minut
);
CREATE INDEX IF NOT EXISTS idx_challenges_expires ON auth_challenges(expires_at);

-- Ustroystva (brauzernyye podpiski Web Push)
CREATE TABLE IF NOT EXISTS devices (
  id            TEXT    PRIMARY KEY,            -- random UUID (generiruyet PWA)
  user_id       TEXT,                           -- privyazka k userу posle login
  endpoint      TEXT    NOT NULL UNIQUE,
  p256dh        TEXT    NOT NULL,
  auth          TEXT    NOT NULL,
  user_agent    TEXT,
  created_at    INTEGER NOT NULL,
  last_seen_at  INTEGER NOT NULL,
  revoked_at    INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_devices_user ON devices(user_id);
CREATE INDEX IF NOT EXISTS idx_devices_last_seen ON devices(last_seen_at);

-- Reminderu
CREATE TABLE IF NOT EXISTS reminders (
  id              TEXT    PRIMARY KEY,
  user_id         TEXT,                         -- glavnyy "vlаdelets"
  device_id       TEXT    NOT NULL,             -- kakoye ustroystvo sozdalo (dlya migratsii)
  title           TEXT    NOT NULL,
  note            TEXT    DEFAULT '',
  fire_at         INTEGER NOT NULL,
  repeat          TEXT    NOT NULL DEFAULT 'none',
  tone            TEXT    NOT NULL DEFAULT 'important',
  status          TEXT    NOT NULL DEFAULT 'active',

  send_count      INTEGER NOT NULL DEFAULT 0,
  last_sent_at    INTEGER,
  next_attempt_at INTEGER,

  acked_at        INTEGER,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,

  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_reminders_user ON reminders(user_id);
CREATE INDEX IF NOT EXISTS idx_reminders_device ON reminders(device_id);
CREATE INDEX IF NOT EXISTS idx_reminders_schedule ON reminders(status, next_attempt_at, fire_at);

-- Telegram privyazka (chat_id -> user_id)
CREATE TABLE IF NOT EXISTS telegram_links (
  chat_id     INTEGER PRIMARY KEY,
  user_id     TEXT    NOT NULL,
  username    TEXT,
  first_name  TEXT,
  linked_at   INTEGER NOT NULL,
  last_msg_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_tg_user ON telegram_links(user_id);

-- Vremennye kody dlya privyazki Telegrama (6-znachnyy code)
CREATE TABLE IF NOT EXISTS telegram_link_codes (
  code        TEXT    PRIMARY KEY,
  user_id     TEXT    NOT NULL,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  consumed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_tg_codes_user ON telegram_link_codes(user_id);
CREATE INDEX IF NOT EXISTS idx_tg_codes_expires ON telegram_link_codes(expires_at);

-- Log otpravlennykh pushey
CREATE TABLE IF NOT EXISTS push_log (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  reminder_id  TEXT,
  device_id    TEXT,
  user_id      TEXT,
  sent_at      INTEGER NOT NULL,
  attempt      INTEGER NOT NULL,
  body         TEXT,
  status       INTEGER,
  error        TEXT
);
CREATE INDEX IF NOT EXISTS idx_push_log_reminder ON push_log(reminder_id, sent_at);

CREATE TABLE IF NOT EXISTS namaz_day_cache (
  user_id      TEXT    NOT NULL,
  date_key     TEXT    NOT NULL,
  timings_json TEXT    NOT NULL,
  timezone     TEXT,
  fetched_at   INTEGER NOT NULL,
  PRIMARY KEY (user_id, date_key)
);

CREATE TABLE IF NOT EXISTS namaz_sent (
  user_id  TEXT    NOT NULL,
  date_key TEXT    NOT NULL,
  prayer   TEXT    NOT NULL,
  sent_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, date_key, prayer)
);

CREATE TABLE IF NOT EXISTS asma_sent (
  user_id    TEXT    NOT NULL,
  date_key   TEXT    NOT NULL,
  name_index INTEGER NOT NULL,
  sent_at    INTEGER NOT NULL,
  PRIMARY KEY (user_id, date_key)
);

CREATE TABLE IF NOT EXISTS news_cache (
  id           TEXT    NOT NULL,
  lang         TEXT    NOT NULL,
  category     TEXT    NOT NULL,
  title        TEXT    NOT NULL,
  source       TEXT    NOT NULL,
  url          TEXT,
  published_at INTEGER NOT NULL,
  fetched_at   INTEGER NOT NULL,
  PRIMARY KEY (id, category)
);

CREATE INDEX IF NOT EXISTS idx_news_cache_pick ON news_cache (category, lang, published_at DESC);

CREATE TABLE IF NOT EXISTS news_feed_state (
  feed_key   TEXT    PRIMARY KEY,
  fetched_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS news_sent (
  user_id TEXT    NOT NULL,
  item_id TEXT    NOT NULL,
  sent_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_news_sent_user ON news_sent (user_id, sent_at);
