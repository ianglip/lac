-- lac v2: zhuyin, radicals, origins, blitz, grammar, authored lessons.

-- 1. Rebuild `items` without the kind CHECK so new kinds (radical, zhuyin) can
--    live next to word / char / component / pattern. Ids are preserved.
--
--    Order matters. Child tables (mastery, attempts, error_bank,
--    item_components) reference "items" by name. Dropping the table counts one
--    deferred foreign-key violation per child row, and SQLite only takes a
--    violation back off the count when the parent row is INSERTed again into a
--    table of that name. So: copy the rows aside, drop, recreate `items`, insert
--    back. (Filling a new table first and renaming it over the old one leaves
--    the count above zero and the commit fails — caught on a copy of prod.)
PRAGMA defer_foreign_keys = on;

CREATE TABLE items_copy AS
  SELECT id, kind, trad, pinyin, zhuyin, gloss, data, created_at, plain FROM items;
DROP TABLE items;
CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,               -- word | char | component | pattern | radical | zhuyin
  trad TEXT NOT NULL,               -- traditional form (pattern: its key; zhuyin: the symbol)
  pinyin TEXT,
  zhuyin TEXT,
  gloss TEXT,
  data TEXT,                        -- JSON, see shared/schemas ItemData
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  plain TEXT,                       -- toneless pinyin search key
  UNIQUE (kind, trad, pinyin)
);
INSERT INTO items (id, kind, trad, pinyin, zhuyin, gloss, data, created_at, plain)
  SELECT id, kind, trad, pinyin, zhuyin, gloss, data, created_at, plain FROM items_copy;
DROP TABLE items_copy;
CREATE INDEX idx_items_kind ON items(kind);
CREATE INDEX idx_items_trad ON items(trad);
CREATE INDEX idx_items_plain ON items(plain);

-- 2. Attested ancient forms of a character (oracle bone / bronze / seal / clerical).
--    The worker fetches `url` once and keeps the image in R2 (/api/glyph).
CREATE TABLE glyphs (
  char TEXT NOT NULL,
  form TEXT NOT NULL,               -- oracle | bronze | seal | clerical
  n INTEGER NOT NULL,               -- variant index, 0 = the one shown by default
  url TEXT NOT NULL,
  src TEXT NOT NULL,                -- sinica | commons
  era TEXT,                         -- "(~1250-1000 BC)"
  note TEXT,                        -- source inscription, e.g. 鐵2.2(甲)
  PRIMARY KEY (char, form, n)
);

-- 3. Timed runs (blitz rounds, the zhuyin sprint): scores and personal bests.
CREATE TABLE runs (
  id INTEGER PRIMARY KEY,
  mode TEXT NOT NULL,               -- blitz | zhuyin-sprint | …
  at INTEGER NOT NULL DEFAULT (unixepoch()),
  ms INTEGER NOT NULL,              -- time played
  score INTEGER NOT NULL DEFAULT 0,
  answered INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  max_combo INTEGER NOT NULL DEFAULT 0,
  new_items INTEGER NOT NULL DEFAULT 0,
  detail TEXT                       -- JSON
);
CREATE INDEX idx_runs_mode ON runs(mode, score DESC);

-- 4. Speedrun splits: the first time each milestone was reached.
CREATE TABLE milestones (
  key TEXT PRIMARY KEY,             -- word:100, radical:60, zhuyin:37 …
  reached_at INTEGER NOT NULL DEFAULT (unixepoch())
);

-- 5. Per-day activity (streak, XP). `day` is the Asia/Taipei calendar day.
CREATE TABLE daily (
  day TEXT PRIMARY KEY,             -- YYYY-MM-DD
  xp INTEGER NOT NULL DEFAULT 0,
  cards INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  seconds INTEGER NOT NULL DEFAULT 0
);

-- 6. The authored lesson path. A lesson is a stored pack plus its place on a track.
CREATE TABLE lessons (
  id INTEGER PRIMARY KEY REFERENCES packs(id),
  slug TEXT NOT NULL UNIQUE,
  track TEXT NOT NULL,              -- foundations | grammar | life
  unit INTEGER NOT NULL DEFAULT 1,
  ord INTEGER NOT NULL,
  title TEXT NOT NULL,
  focus TEXT,
  grammar TEXT,                     -- JSON array of grammar-point keys it teaches
  done_at INTEGER
);
CREATE INDEX idx_lessons_track ON lessons(track, unit, ord);
