-- Kanji test practice (shared/kanjiTest.ts): a test kanji you put off for
-- later, and each practice question's misses and rights, for "weakest
-- first". Which list the questions come from and the test date are in
-- settings ('kanji_test').
ALTER TABLE kanji ADD COLUMN later INTEGER NOT NULL DEFAULT 0;

CREATE TABLE kanji_practice (
  question TEXT PRIMARY KEY,
  misses INTEGER NOT NULL DEFAULT 0,
  rights INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
