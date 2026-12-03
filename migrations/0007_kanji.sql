-- Kanji you have made your own: a row per kanji you've given a memory hook (kept, NULL, when cleared)
-- (what a kanji is, its readings and meanings, is in the dictionary database).
-- Words and kanji are linked through the characters a word is written with.
CREATE TABLE kanji (
  literal TEXT PRIMARY KEY,
  hook TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
