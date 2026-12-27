CREATE TABLE users (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('learner','lead','trainer','auditor','admin')),
  track text NOT NULL,
  team text NOT NULL DEFAULT '',
  hired_on text,
  due_on text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  pass_hash text NOT NULL,
  created_at timestamptz NOT NULL,
  last_seen_at timestamptz
);
CREATE TABLE invites (
  id text PRIMARY KEY,
  kind text NOT NULL DEFAULT 'invite' CHECK (kind IN ('invite','reset')),
  token_hash text NOT NULL UNIQUE,
  email text NOT NULL,
  name text NOT NULL DEFAULT '',
  role text NOT NULL,
  track text NOT NULL,
  team text NOT NULL DEFAULT '',
  hired_on text,
  due_on text,
  user_id text REFERENCES users(id),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at timestamptz
);
CREATE INDEX invites_email ON invites(email);
CREATE TABLE sessions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE progress (
  user_id text NOT NULL REFERENCES users(id),
  module_id text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (user_id, module_id)
);
CREATE TABLE attempts (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  kind text NOT NULL CHECK (kind IN ('boss','fast')),
  module_id text NOT NULL,
  questions jsonb NOT NULL,
  answers jsonb,
  score int,
  total int NOT NULL,
  passed boolean,
  weak jsonb,
  started_at timestamptz NOT NULL,
  submitted_at timestamptz
);
-- one open attempt per person and test, even if two requests arrive together
CREATE UNIQUE INDEX attempts_one_open ON attempts(user_id, kind, module_id) WHERE submitted_at IS NULL;
CREATE TABLE signoffs (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  by_id text NOT NULL,
  by_name text NOT NULL,
  at timestamptz NOT NULL,
  items jsonb NOT NULL,
  note text NOT NULL DEFAULT ''
);
CREATE TABLE surveys (
  user_id text PRIMARY KEY REFERENCES users(id),
  at timestamptz NOT NULL,
  answers jsonb NOT NULL,
  note text NOT NULL DEFAULT ''
);
CREATE TABLE settings (key text PRIMARY KEY, value jsonb NOT NULL);
CREATE TABLE events (
  id text PRIMARY KEY,
  at timestamptz NOT NULL,
  actor text NOT NULL,
  action text NOT NULL,
  target text NOT NULL DEFAULT '',
  detail jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX events_at ON events(at);
CREATE INDEX events_action_target ON events(action, target);
-- ISO 9001 clause 7.5.3: protect records from unintended change. The audit log can only grow.
CREATE FUNCTION events_append_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'the audit log is append-only'; END $$;
CREATE TRIGGER events_no_change BEFORE UPDATE OR DELETE ON events FOR EACH ROW EXECUTE FUNCTION events_append_only();
