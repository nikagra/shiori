-- Kanji, a kind of entry of their own beside the words: one row per kanji
-- from KANJIDIC2 with its parts from KRADFILE, as JSON (shared/kanjiEntry.ts
-- KanjiEntry). Loaded in chunks named k001, k002, … with the word chunks
-- (scripts/dict-load.ts); meta 'kanji_version' names the KANJIDIC2
-- and KRADFILE releases, 'kanji_chunks' how many chunks they come in.
CREATE TABLE kanji (
  literal TEXT PRIMARY KEY,
  data TEXT NOT NULL
);
