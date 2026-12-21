-- Kanji readings through your words (Mikita, 21 Dec 2026): a kanji's on and
-- kun sides become one card per reading (an on reading, or a kun reading's
-- stem: 細 has ほそ and こま), each asked inside one of your words that reads
-- the kanji so (明るい for あか, 説明 for メイ). `reading` names the card's
-- reading; it is '' for meaning and writing, and for the on and kun cards
-- from before, which are no longer asked: each reading's card starts from
-- its kind's old schedule, so nothing comes due at once.
PRAGMA defer_foreign_keys = true;

CREATE TABLE kanji_cards_new (
  id INTEGER PRIMARY KEY,
  literal TEXT NOT NULL,
  vector TEXT NOT NULL CHECK (vector IN ('meaning', 'on', 'kun', 'writing')),
  reading TEXT NOT NULL DEFAULT '',
  due TEXT NOT NULL,
  state INTEGER NOT NULL,
  lapses INTEGER NOT NULL,
  fsrs TEXT NOT NULL,                -- full FSRS card as JSON
  created_at TEXT NOT NULL,
  UNIQUE (literal, vector, reading)
);
INSERT INTO kanji_cards_new (id, literal, vector, reading, due, state, lapses, fsrs, created_at)
  SELECT id, literal, vector, '', due, state, lapses, fsrs, created_at FROM kanji_cards;
DROP TABLE kanji_cards;
ALTER TABLE kanji_cards_new RENAME TO kanji_cards;
CREATE INDEX kanji_cards_due ON kanji_cards (due);

-- Which reading a graded on or kun card asked ('' as above).
ALTER TABLE kanji_review_log ADD COLUMN reading TEXT NOT NULL DEFAULT '';
