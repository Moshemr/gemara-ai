-- Only a successful second confirmation permits sending an address to Sender.
CREATE TABLE mailing (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  confirmation TEXT UNIQUE,
  expires INTEGER,
  confirmed_at INTEGER,
  subscriber TEXT,
  reminder_stop TEXT UNIQUE,
  reminded_on TEXT
);
CREATE INDEX due_reminders ON user_settings(time, reminders);
CREATE TRIGGER mail_requested AFTER INSERT ON user_settings
BEGIN
  INSERT INTO mailing (user_id) VALUES (NEW.user_id);
END;
CREATE TRIGGER mail_cancelled AFTER UPDATE OF newsletter, reminders ON user_settings
BEGIN
  UPDATE mailing SET
    confirmed_at = CASE WHEN NEW.newsletter = 0 THEN NULL ELSE confirmed_at END,
    confirmation = CASE WHEN NEW.newsletter = 0 THEN NULL ELSE confirmation END,
    expires = CASE WHEN NEW.newsletter = 0 THEN NULL ELSE expires END,
    reminder_stop = CASE WHEN NEW.reminders = 0 THEN NULL ELSE reminder_stop END
    WHERE user_id = NEW.user_id;
END;
