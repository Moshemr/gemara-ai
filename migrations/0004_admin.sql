-- Identity remains keyed by Google subject. Sessions never contain a cached role.
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'student'
  CHECK(role IN ('student','admin','super_admin'));
ALTER TABLE sessions ADD COLUMN admin_last_at INTEGER;
CREATE INDEX user_roles ON users(role);

-- No request URLs, query strings, email addresses, notebook data or raw IPs.
-- Leave an anonymous record when a referenced user exercises self-deletion.
CREATE TABLE admin_audit (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  action TEXT NOT NULL,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  target_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  previous_role TEXT,
  new_role TEXT
);
CREATE INDEX admin_audit_at ON admin_audit(at);
CREATE UNIQUE INDEX one_bootstrap ON admin_audit(action) WHERE action='bootstrap';

-- Both guards run inside SQLite, including for concurrent demotions or self-deletes.
CREATE TRIGGER keep_super_role BEFORE UPDATE OF role ON users
WHEN OLD.role='super_admin' AND NEW.role<>'super_admin'
  AND NOT EXISTS(SELECT 1 FROM users WHERE role='super_admin' AND id<>OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'last super admin');
END;

CREATE TRIGGER keep_super_user BEFORE DELETE ON users
WHEN OLD.role='super_admin'
  AND NOT EXISTS(SELECT 1 FROM users WHERE role='super_admin' AND id<>OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'last super admin');
END;

-- In phase one only bootstrap changes a role via the application. The verified
-- owner is the actor for that grant. Manual changes have no signed-in actor.
CREATE TRIGGER admin_role_changed AFTER UPDATE OF role ON users
WHEN OLD.role<>NEW.role
BEGIN
  UPDATE users SET revision=revision+1 WHERE id=NEW.id;
  INSERT INTO admin_audit(at, action, actor_id, target_id, previous_role, new_role)
  SELECT CAST(unixepoch('subsec')*1000 AS INTEGER),
    CASE WHEN first_grant THEN 'bootstrap' ELSE 'role_changed' END,
    CASE WHEN first_grant THEN NEW.id END, NEW.id, OLD.role, NEW.role
  FROM (SELECT NEW.role='super_admin'
    AND NOT EXISTS(SELECT 1 FROM users WHERE role='super_admin' AND id<>NEW.id)
    AND NOT EXISTS(SELECT 1 FROM admin_audit WHERE action='bootstrap') AS first_grant);
END;
