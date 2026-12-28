-- Keep only the account-level start and latest opening beyond 90 days.
-- The achievement table already covers dated completions.
DROP TRIGGER learning_rollup;
CREATE TRIGGER learning_rollup AFTER INSERT ON learning_events
BEGIN
  INSERT INTO learning_days (user_id, day, first_at, last_at)
    VALUES (NEW.user_id, NEW.day, NEW.at, NEW.at)
    ON CONFLICT(user_id, day) DO UPDATE SET
      first_at = MIN(first_at, NEW.at), last_at = MAX(last_at, NEW.at);
  INSERT INTO learning_milestones (user_id, kind, item_key, first_at, last_at)
    SELECT NEW.user_id, NEW.kind, '', NEW.at, NEW.at WHERE NEW.kind = 'step_opened'
    ON CONFLICT(user_id, kind, item_key) DO UPDATE SET
      first_at = MIN(first_at, NEW.at), last_at = MAX(last_at, NEW.at);
  INSERT INTO learning_achievements (user_id, kind, item_key, day, at)
    SELECT NEW.user_id, NEW.kind, NEW.item_key, NEW.day, NEW.at
    WHERE NEW.kind IN ('sugya_completed', 'daf_completed', 'tractate_completed')
    ON CONFLICT(user_id, kind, item_key, day) DO UPDATE SET at = MIN(at, NEW.at);
END;
