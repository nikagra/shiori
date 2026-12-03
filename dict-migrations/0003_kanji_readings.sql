-- Each kanji's readings, for finding kanji by how they're read (こう #kanji,
-- kou #kanji): on readings in hiragana, and each kun reading both as its stem
-- (かま for かま.える) and whole (かまえる). Loaded with the kanji chunks
-- (shared/kanjiEntry.ts kanjiChunkSql). Without rowid, one row write each.
CREATE TABLE kanji_readings (
  reading TEXT NOT NULL,
  literal TEXT NOT NULL,
  PRIMARY KEY (reading, literal)
) WITHOUT ROWID;
