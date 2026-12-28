-- Set the measurement boundary only after the notice is live and collection is enabled.
CREATE TABLE measurement_start (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  started_at INTEGER NOT NULL
);
CREATE INDEX admin_registrations ON users(created_at, role);
CREATE INDEX admin_progress ON progress(field, user_id, item_key)
  WHERE field IN ('done','current','unclear','tosafotUnclear') AND value <> 'null';
