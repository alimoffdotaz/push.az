ALTER TABLE users ADD COLUMN asma_enabled INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS asma_sent (
  user_id    TEXT    NOT NULL,
  date_key   TEXT    NOT NULL,
  name_index INTEGER NOT NULL,
  sent_at    INTEGER NOT NULL,
  PRIMARY KEY (user_id, date_key)
);
