-- Timestamps are Unix milliseconds. Personal data is owned by the authenticated user.
CREATE TABLE audit_log (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX audit_owner ON audit_log(user_id, at);

CREATE TABLE consents (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK(type IN ('terms', 'newsletter', 'reminders')),
  granted INTEGER NOT NULL CHECK(granted IN (0, 1)),
  version TEXT NOT NULL,
  at INTEGER NOT NULL,
  source TEXT NOT NULL
);
CREATE INDEX consent_owner ON consents(user_id, at);

-- Revision advances in the same transaction as the rows a client would see.
ALTER TABLE users ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
CREATE TRIGGER profile_changed AFTER UPDATE OF display_name, email ON users
WHEN OLD.display_name <> NEW.display_name OR OLD.email <> NEW.email
BEGIN
  UPDATE users SET revision = revision + 1 WHERE id = NEW.id;
END;

CREATE TABLE user_settings (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pace_type TEXT NOT NULL CHECK(pace_type IN ('none', 'daf', 'amud')),
  pace_target INTEGER NOT NULL CHECK(pace_target BETWEEN 1 AND 31),
  newsletter INTEGER NOT NULL CHECK(newsletter IN (0, 1)),
  reminders INTEGER NOT NULL CHECK(reminders IN (0, 1)),
  days TEXT NOT NULL CHECK(json_valid(days)),
  time TEXT NOT NULL
);

CREATE TRIGGER settings_created AFTER INSERT ON user_settings
BEGIN
  UPDATE users SET revision = revision + 1 WHERE id = NEW.user_id;
  INSERT INTO consents (user_id, type, granted, version, at, source)
    SELECT NEW.user_id, 'newsletter', 1, '1', CAST(unixepoch('subsec')*1000 AS INTEGER), 'settings'
    WHERE NEW.newsletter = 1;
  INSERT INTO consents (user_id, type, granted, version, at, source)
    SELECT NEW.user_id, 'reminders', 1, '1', CAST(unixepoch('subsec')*1000 AS INTEGER), 'settings'
    WHERE NEW.reminders = 1;
END;

CREATE TRIGGER settings_changed AFTER UPDATE ON user_settings
BEGIN
  UPDATE users SET revision = revision + 1 WHERE id = NEW.user_id;
  INSERT INTO consents (user_id, type, granted, version, at, source)
    SELECT NEW.user_id, 'newsletter', NEW.newsletter, '1', CAST(unixepoch('subsec')*1000 AS INTEGER), 'settings'
    WHERE NEW.newsletter <> OLD.newsletter;
  INSERT INTO consents (user_id, type, granted, version, at, source)
    SELECT NEW.user_id, 'reminders', NEW.reminders, '1', CAST(unixepoch('subsec')*1000 AS INTEGER), 'settings'
    WHERE NEW.reminders <> OLD.reminders;
END;

-- Existing backups allow one note per step and one per Tosafot. Use these
-- stable source IDs as logical keys even on devices with different UUIDs.
-- One table lets a single atomic UPSERT handle all these types, including
-- explicit undo operations. JSON null is a tombstone, never an absent row.
CREATE TABLE progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  field TEXT NOT NULL,
  item_key TEXT NOT NULL,
  id TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  value TEXT NOT NULL CHECK(json_valid(value)),
  PRIMARY KEY(user_id, field, item_key),
  UNIQUE(user_id, id)
) WITHOUT ROWID;

CREATE VIEW sugya_state AS
  SELECT * FROM progress WHERE field IN ('unclear', 'review');
CREATE VIEW tosafot_state AS
  SELECT * FROM progress WHERE field IN ('tosafotDone', 'tosafotStarred', 'tosafotUnclear');
CREATE VIEW notes AS
  SELECT *, CASE WHEN value = 'null' THEN updated_at END AS deleted_at
  FROM progress WHERE field IN ('notes', 'tosafotNotes');

CREATE TRIGGER progress_created AFTER INSERT ON progress
BEGIN
  UPDATE users SET revision = revision + 1 WHERE id = NEW.user_id;
END;
CREATE TRIGGER progress_changed AFTER UPDATE ON progress
BEGIN
  UPDATE users SET revision = revision + 1 WHERE id = NEW.user_id;
END;

-- BEFORE INSERT also sees revisions which lose the upsert race. Preserve
-- those texts alongside earlier winners, without duplicates on retries.
CREATE TABLE note_versions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  field TEXT NOT NULL,
  item_key TEXT NOT NULL,
  id TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY(user_id, field, item_key, id, updated_at)
) WITHOUT ROWID;
CREATE TRIGGER remember_note BEFORE INSERT ON progress
WHEN NEW.field IN ('notes', 'tosafotNotes') AND NEW.value <> 'null'
BEGIN
  INSERT OR IGNORE INTO note_versions (user_id, field, item_key, id, updated_at, value)
    VALUES (NEW.user_id, NEW.field, NEW.item_key, NEW.id, NEW.updated_at, NEW.value);
END;

-- Consent belongs to the address that was verified when the learner opted in.
CREATE TRIGGER address_changed AFTER UPDATE OF email ON users
WHEN OLD.email <> NEW.email
BEGIN
  UPDATE user_settings SET newsletter = 0, reminders = 0
    WHERE user_id = NEW.id AND (newsletter = 1 OR reminders = 1);
END;
