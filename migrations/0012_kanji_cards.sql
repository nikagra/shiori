-- Kanji review (kanji learning path, phase 3; Mikita, 8 Dec 2026;
-- shared/kanjiReview.ts): an introduced kanji is kept by FSRS along four
-- separate sides, each its own card with its own schedule: its meaning, its
-- on readings, its kun readings, and writing it (stroke order included). The
-- on or kun side is asked only while the kanji has a reading of that kind to
-- ask: one your lesson words use, or one you switched on by hand. A side
-- that goes away keeps its card, unasked.
CREATE TABLE kanji_cards (
  id INTEGER PRIMARY KEY,
  literal TEXT NOT NULL,
  vector TEXT NOT NULL CHECK (vector IN ('meaning', 'on', 'kun', 'writing')),
  due TEXT NOT NULL,
  state INTEGER NOT NULL,
  lapses INTEGER NOT NULL,
  fsrs TEXT NOT NULL,                -- full FSRS card as JSON
  created_at TEXT NOT NULL,
  UNIQUE (literal, vector)
);
CREATE INDEX kanji_cards_due ON kanji_cards (due);

-- Kanji reviews are logged as word reviews are (review_log), in a table of
-- their own: review_log rows belong to a word's card.
CREATE TABLE kanji_review_log (
  id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES kanji_cards (id),
  literal TEXT NOT NULL,
  vector TEXT NOT NULL CHECK (vector IN ('meaning', 'on', 'kun', 'writing')),
  rating INTEGER NOT NULL,
  state_before INTEGER NOT NULL,
  answer TEXT,
  correct INTEGER,
  duration_ms INTEGER,
  reviewed_at TEXT NOT NULL
);
CREATE INDEX kanji_review_log_time ON kanji_review_log (reviewed_at);

-- A reading switched on or off by hand on the kanji's page (asked 1 or 0):
-- it wins over what your lesson words use. No row: the words decide.
CREATE TABLE kanji_readings (
  literal TEXT NOT NULL,
  reading TEXT NOT NULL,             -- as KANJIDIC writes it: コウ, かま.える
  asked INTEGER NOT NULL CHECK (asked IN (0, 1)),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (literal, reading)
);
