CREATE TABLE installations (
  id TEXT PRIMARY KEY,
  credential_hash TEXT NOT NULL,
  revision INTEGER NOT NULL,
  change_key TEXT NOT NULL,
  locale TEXT NOT NULL CHECK(locale IN ('id','en')),
  endpoint TEXT,
  p256dh TEXT,
  auth TEXT
);
CREATE TABLE reminders (
  installation_id TEXT NOT NULL REFERENCES installations(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  task TEXT NOT NULL,
  due INTEGER NOT NULL,
  sent_at INTEGER,
  locked_until INTEGER NOT NULL DEFAULT 0,
  next_attempt INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (installation_id, id)
);
CREATE INDEX reminders_due ON reminders (due, next_attempt) WHERE sent_at IS NULL;
