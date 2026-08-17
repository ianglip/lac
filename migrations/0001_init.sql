-- lac initial schema
-- Items: every teachable unit — word/chunk, grammar pattern, character, component.

CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('word','pattern','char','component')),
  trad TEXT NOT NULL,               -- traditional form (or pattern key for grammar)
  pinyin TEXT,                      -- tone-marked pinyin (Taiwan reading)
  zhuyin TEXT,                      -- ㄅㄆㄇㄈ with tone marks
  gloss TEXT,                       -- primary EN gloss
  data TEXT,                        -- JSON: senses, pos, tocfl_band, tags, etymology, taiwan_notes…
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE (kind, trad, pinyin)
);
CREATE INDEX idx_items_kind ON items(kind);
CREATE INDEX idx_items_trad ON items(trad);

-- Character → component decomposition (ground truth from IDS data; role from generation).
CREATE TABLE item_components (
  char_item_id INTEGER NOT NULL REFERENCES items(id),
  component_item_id INTEGER NOT NULL REFERENCES items(id),
  role TEXT,                        -- semantic | phonetic | form
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (char_item_id, component_item_id, position)
);

-- FSRS memory state per item.
CREATE TABLE mastery (
  item_id INTEGER PRIMARY KEY REFERENCES items(id),
  state TEXT NOT NULL,              -- JSON: FSRS card
  due_at INTEGER,
  last_review_at INTEGER,
  source TEXT NOT NULL DEFAULT 'session',  -- session | placement | import
  modality_stats TEXT               -- JSON: per-modality error stats
);
CREATE INDEX idx_mastery_due ON mastery(due_at);

-- Pre-generated curriculum skeleton (units → lessons).
CREATE TABLE course_units (
  id INTEGER PRIMARY KEY,
  ord INTEGER NOT NULL,
  title TEXT NOT NULL,
  data TEXT NOT NULL                -- JSON: can-do goals, lessons, vocab/grammar item ids
);

-- Generated packs (lesson sessions, topic-of-the-day, reviews, placement).
CREATE TABLE packs (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('lesson','topic','review','placement')),
  title TEXT NOT NULL,
  topic TEXT,
  status TEXT NOT NULL DEFAULT 'ready',  -- generating | ready | failed
  data TEXT NOT NULL,               -- JSON: full pack, exercises inline
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE attempts (
  id INTEGER PRIMARY KEY,
  pack_id INTEGER REFERENCES packs(id),
  item_id INTEGER REFERENCES items(id),
  exercise_type TEXT NOT NULL,
  correct INTEGER NOT NULL,
  detail TEXT,                      -- JSON: given answer, grading breakdown
  at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_attempts_item ON attempts(item_id);

-- Items that keep going wrong, per exercise type — feeds re-drills.
CREATE TABLE error_bank (
  item_id INTEGER NOT NULL REFERENCES items(id),
  exercise_type TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  last_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (item_id, exercise_type)
);

-- "Words I already know" submissions (raw text kept for auditability).
CREATE TABLE known_imports (
  id INTEGER PRIMARY KEY,
  raw TEXT NOT NULL,
  matched INTEGER NOT NULL,
  at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Provider spend tracking (drives the cost page).
CREATE TABLE usage_log (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL DEFAULT (unixepoch()),
  provider TEXT NOT NULL,           -- anthropic | openai | dashscope | azure
  op TEXT NOT NULL,                 -- generate | grade | tts | stt | tutor
  model TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  chars INTEGER,
  seconds REAL,
  cost_usd REAL
);
