-- Pair test practice (pairs, phase 2b; Mikita, 18-19 Dec 2026;
-- shared/pairTest.ts): a set's pairs in the school test's shape, a sentence
-- with a blank a side. Each side's last answer is kept, so the pairs missed
-- come first next time; like kanji test practice, it sends no review grades.
CREATE TABLE pair_practice (
  pair_id INTEGER NOT NULL REFERENCES pairs (id),
  side TEXT NOT NULL CHECK (side IN ('first', 'second')),
  right INTEGER NOT NULL CHECK (right IN (0, 1)),
  answered_at TEXT NOT NULL,
  PRIMARY KEY (pair_id, side)
);
