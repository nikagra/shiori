-- Pair review (pairs, phase 2; Mikita, 17-19 Dec 2026; shared/pairReview.ts):
-- a pair is learned in a small group of its set (Learn, then a check), and
-- from then on FSRS keeps it along two sides, each its own card, as his
-- notepad does it: the pair in its order shown, recall its meanings
-- ('meaning'), and its meanings shown, recall the pair in its order
-- ('pair'). A pair easy to confuse (kind 'confusable') has no order, so no
-- cards.

-- When its group's check was finished, or you marked it known. NULL: not yet.
ALTER TABLE pairs ADD COLUMN introduced_at TEXT;

CREATE TABLE pair_cards (
  id INTEGER PRIMARY KEY,
  pair_id INTEGER NOT NULL REFERENCES pairs (id),
  side TEXT NOT NULL CHECK (side IN ('meaning', 'pair')),
  due TEXT NOT NULL,
  state INTEGER NOT NULL,
  lapses INTEGER NOT NULL,
  fsrs TEXT NOT NULL,                -- full FSRS card as JSON
  created_at TEXT NOT NULL,
  UNIQUE (pair_id, side)
);
CREATE INDEX pair_cards_due ON pair_cards (due);

-- Pair reviews, logged as kanji reviews are.
CREATE TABLE pair_review_log (
  id INTEGER PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES pair_cards (id),
  pair_id INTEGER NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('meaning', 'pair')),
  rating INTEGER NOT NULL,
  state_before INTEGER NOT NULL,
  answer TEXT,
  correct INTEGER,
  duration_ms INTEGER,
  reviewed_at TEXT NOT NULL
);
CREATE INDEX pair_review_log_time ON pair_review_log (reviewed_at);
