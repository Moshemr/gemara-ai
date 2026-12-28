-- Only explicitly consented study actions. Progress and notebooks remain independent.
CREATE TABLE learning_events (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN (
    'step_opened', 'step_completed', 'review_revealed', 'chavruta_created', 'chavruta_joined',
    'sugya_completed', 'daf_completed', 'tractate_completed'
  )),
  item_key TEXT NOT NULL,
  at INTEGER NOT NULL,
  day TEXT NOT NULL,
  PRIMARY KEY (user_id, id)
) WITHOUT ROWID;
CREATE INDEX learning_recent ON learning_events(at, user_id);
CREATE INDEX learning_timeline ON learning_events(user_id, at);

-- Day keys are Israel civil dates, including 23 and 25 hour days.
CREATE TABLE learning_days (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, day)
) WITHOUT ROWID;
CREATE INDEX learning_dates ON learning_days(day, user_id);

CREATE TABLE learning_milestones (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  item_key TEXT NOT NULL,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind, item_key)
) WITHOUT ROWID;

CREATE TABLE learning_achievements (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  item_key TEXT NOT NULL,
  day TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind, item_key, day)
) WITHOUT ROWID;
CREATE INDEX learning_completions ON learning_achievements(day, kind, user_id);

-- SQLite fires AFTER INSERT only for a genuinely new event, including on retried batches.
CREATE TRIGGER learning_rollup AFTER INSERT ON learning_events
BEGIN
  INSERT INTO learning_days (user_id, day, first_at, last_at)
    VALUES (NEW.user_id, NEW.day, NEW.at, NEW.at)
    ON CONFLICT(user_id, day) DO UPDATE SET
      first_at = MIN(first_at, NEW.at), last_at = MAX(last_at, NEW.at);
  INSERT INTO learning_milestones (user_id, kind, item_key, first_at, last_at)
    VALUES (NEW.user_id, NEW.kind, NEW.item_key, NEW.at, NEW.at)
    ON CONFLICT(user_id, kind, item_key) DO UPDATE SET
      first_at = MIN(first_at, NEW.at), last_at = MAX(last_at, NEW.at);
  INSERT INTO learning_achievements (user_id, kind, item_key, day, at)
    SELECT NEW.user_id, NEW.kind, NEW.item_key, NEW.day, NEW.at
    WHERE NEW.kind IN ('sugya_completed', 'daf_completed', 'tractate_completed')
    ON CONFLICT(user_id, kind, item_key, day) DO UPDATE SET at = MIN(at, NEW.at);
END;

-- Anonymous study is a daily total only. No event log or browser/session identifier.
CREATE TABLE guest_days (
  day TEXT PRIMARY KEY NOT NULL,
  sessions INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
