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
