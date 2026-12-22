-- Kanji readings through your words (Mikita, 21 Dec 2026): a kanji's on and
-- kun sides become one card per reading (an on reading, or a kun reading's
-- stem: 細 has ほそ and こま), each asked inside one of your words that reads
-- the kanji so (明るい for あか, 説明 for メイ). `reading` names the card's
-- reading; it is '' for meaning and writing, and for the on and kun cards
-- from before, which are no longer asked: the reading cards first made for
-- such a kanji start from its kind's old schedule, so nothing comes due at
-- once, and `carried_from` names the old card, whose review history counts
-- as theirs. A reading added later starts fresh, as any new card does.
PRAGMA defer_foreign_keys = true;

-- The cards are set aside and put back into the new table under the same
-- name and ids, so the review log's rows find their cards again before the
-- transaction ends (renaming a new table into place would leave them
-- counted as orphans).
CREATE TABLE kanji_cards_old AS SELECT * FROM kanji_cards;
DROP TABLE kanji_cards;
CREATE TABLE kanji_cards (
  id INTEGER PRIMARY KEY,
  literal TEXT NOT NULL,
  vector TEXT NOT NULL CHECK (vector IN ('meaning', 'on', 'kun', 'writing')),
  reading TEXT NOT NULL DEFAULT '',
  due TEXT NOT NULL,
  state INTEGER NOT NULL,
  lapses INTEGER NOT NULL,
  fsrs TEXT NOT NULL,                -- full FSRS card as JSON
  created_at TEXT NOT NULL,
  carried_from INTEGER,              -- the old on/kun card it went on from
  UNIQUE (literal, vector, reading)
);
INSERT INTO kanji_cards (id, literal, vector, reading, due, state, lapses, fsrs, created_at)
  SELECT id, literal, vector, '', due, state, lapses, fsrs, created_at FROM kanji_cards_old;
DROP TABLE kanji_cards_old;
CREATE INDEX kanji_cards_due ON kanji_cards (due);

-- Which reading a graded on or kun card asked ('' as above).
ALTER TABLE kanji_review_log ADD COLUMN reading TEXT NOT NULL DEFAULT '';
