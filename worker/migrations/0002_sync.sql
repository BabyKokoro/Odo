CREATE TABLE sync_spaces (
  id TEXT PRIMARY KEY,
  records TEXT NOT NULL,
  recovery_hash TEXT NOT NULL UNIQUE,
  revision INTEGER NOT NULL CHECK(revision > 0)
);

CREATE TABLE sync_devices (
  id TEXT PRIMARY KEY,
  space_id TEXT NOT NULL REFERENCES sync_spaces(id) ON DELETE CASCADE,
  credential_hash TEXT NOT NULL,
  label TEXT NOT NULL,
  push_id TEXT UNIQUE
);
CREATE INDEX sync_devices_space ON sync_devices(space_id);

CREATE TABLE sync_invites (
  id TEXT PRIMARY KEY,
  proof_hash TEXT NOT NULL,
  label TEXT NOT NULL,
  expires INTEGER NOT NULL,
  device_id TEXT NOT NULL,
  space_id TEXT REFERENCES sync_spaces(id) ON DELETE CASCADE,
  consumed INTEGER
);
CREATE INDEX sync_invites_expiry ON sync_invites(expires);

CREATE TABLE sync_erased_devices (
  id TEXT PRIMARY KEY,
  credential_hash TEXT NOT NULL
);

CREATE TABLE sync_retired_push (
  id TEXT PRIMARY KEY
);
CREATE TRIGGER sync_prevent_old_push_insert BEFORE INSERT ON installations
WHEN EXISTS(SELECT 1 FROM sync_retired_push WHERE id=NEW.id)
BEGIN
  SELECT RAISE(IGNORE);
END;
CREATE TRIGGER sync_prevent_old_push_update BEFORE UPDATE ON installations
WHEN EXISTS(SELECT 1 FROM sync_retired_push WHERE id=NEW.id)
BEGIN
  SELECT RAISE(IGNORE);
END;

CREATE TABLE sync_attempts (
  bucket TEXT PRIMARY KEY,
  expires INTEGER NOT NULL,
  count INTEGER NOT NULL
);
CREATE INDEX sync_attempts_expiry ON sync_attempts(expires);
