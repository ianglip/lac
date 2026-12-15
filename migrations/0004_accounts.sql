-- Accounts: username + password sign-in, progress kept per user.
--
-- Everything recorded before this migration belongs to user 1 (the owner,
-- username "ian"). That account starts without a password: the owner's existing
-- sign-ins (the API token, the PIN cookie) keep working as user 1, and the app
-- asks him to choose a password once.
--
-- Tables keyed by item / day / key get user_id in their primary key, so they are
-- rebuilt (copy aside, drop, recreate, copy back — nothing references them).
-- attempts and runs only gain a column. user_id defaults to 0 (no one) where a
-- default is needed, so a write that forgets the user never lands on the owner.

PRAGMA defer_foreign_keys = on;

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash TEXT,                   -- pbkdf2-sha256$<iterations>$<salt b64>$<hash b64>; NULL = not chosen yet
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  fails INTEGER NOT NULL DEFAULT 0, -- wrong passwords in a row
  locked_until INTEGER NOT NULL DEFAULT 0
);
INSERT INTO users (id, username) VALUES (1, 'ian');

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,      -- SHA-256 of the cookie value
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  seen_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

-- mastery: (user, item)
CREATE TABLE mastery_copy AS SELECT * FROM mastery;
DROP TABLE mastery;
CREATE TABLE mastery (
  user_id INTEGER NOT NULL REFERENCES users(id),
  item_id INTEGER NOT NULL REFERENCES items(id),
  state TEXT NOT NULL,
  due_at INTEGER,
  last_review_at INTEGER,
  source TEXT NOT NULL DEFAULT 'session',
  modality_stats TEXT,
  PRIMARY KEY (user_id, item_id)
);
INSERT INTO mastery (user_id, item_id, state, due_at, last_review_at, source, modality_stats)
  SELECT 1, item_id, state, due_at, last_review_at, source, modality_stats FROM mastery_copy;
DROP TABLE mastery_copy;
CREATE INDEX idx_mastery_due ON mastery(user_id, due_at);

-- error_bank: (user, item, exercise type)
CREATE TABLE error_bank_copy AS SELECT * FROM error_bank;
DROP TABLE error_bank;
CREATE TABLE error_bank (
  user_id INTEGER NOT NULL REFERENCES users(id),
  item_id INTEGER NOT NULL REFERENCES items(id),
  exercise_type TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  last_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (user_id, item_id, exercise_type)
);
INSERT INTO error_bank (user_id, item_id, exercise_type, count, last_at)
  SELECT 1, item_id, exercise_type, count, last_at FROM error_bank_copy;
DROP TABLE error_bank_copy;

-- milestones: (user, key)
CREATE TABLE milestones_copy AS SELECT * FROM milestones;
DROP TABLE milestones;
CREATE TABLE milestones (
  user_id INTEGER NOT NULL REFERENCES users(id),
  key TEXT NOT NULL,
  reached_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (user_id, key)
);
INSERT INTO milestones (user_id, key, reached_at) SELECT 1, key, reached_at FROM milestones_copy;
DROP TABLE milestones_copy;

-- daily: (user, day)
CREATE TABLE daily_copy AS SELECT * FROM daily;
DROP TABLE daily;
CREATE TABLE daily (
  user_id INTEGER NOT NULL REFERENCES users(id),
  day TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0,
  cards INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  seconds INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);
INSERT INTO daily (user_id, day, xp, cards, correct, seconds)
  SELECT 1, day, xp, cards, correct, seconds FROM daily_copy;
DROP TABLE daily_copy;

-- settings: (user, key); user 0 holds app-wide values (the PIN throttle).
CREATE TABLE settings_copy AS SELECT * FROM settings;
DROP TABLE settings;
CREATE TABLE settings (
  user_id INTEGER NOT NULL DEFAULT 0,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);
INSERT INTO settings (user_id, key, value)
  SELECT CASE WHEN key LIKE 'pin.%' THEN 0 ELSE 1 END, key, value FROM settings_copy;
DROP TABLE settings_copy;

-- attempts and runs: who answered.
ALTER TABLE attempts ADD COLUMN user_id INTEGER NOT NULL DEFAULT 0;
UPDATE attempts SET user_id = 1;
CREATE INDEX idx_attempts_user ON attempts(user_id, item_id);

ALTER TABLE runs ADD COLUMN user_id INTEGER NOT NULL DEFAULT 0;
UPDATE runs SET user_id = 1;
DROP INDEX idx_runs_mode;
CREATE INDEX idx_runs_mode ON runs(user_id, mode, score DESC);

-- Finished lessons, per user (lessons.done_at is no longer read).
CREATE TABLE lesson_done (
  user_id INTEGER NOT NULL REFERENCES users(id),
  lesson_id INTEGER NOT NULL REFERENCES lessons(id),
  done_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (user_id, lesson_id)
);
INSERT INTO lesson_done (user_id, lesson_id, done_at)
  SELECT 1, id, done_at FROM lessons WHERE done_at IS NOT NULL;
