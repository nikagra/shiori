-- A word can be in several lists (Mikita, 9 Dec 2026: "Word progress is a
-- property of a user and dictionary, not list"). list_words holds every list
-- a word is in, with its place in that list; words.list_id stays as the list
-- that paces it (its share of new cards): the first list it came in with,
-- then the list of the page it's learned on.
CREATE TABLE list_words (
  list_id INTEGER NOT NULL REFERENCES lists (id),
  word_id INTEGER NOT NULL REFERENCES words (id),
  position INTEGER NOT NULL,             -- order in the list, and for its next page
  added_at TEXT NOT NULL,
  PRIMARY KEY (list_id, word_id)
);
CREATE INDEX list_words_word ON list_words (word_id);
CREATE INDEX list_words_order ON list_words (list_id, position);

-- Every word starts in the one list it was in. shared/backup.ts runs the same
-- SQL after loading a backup from before this migration.
INSERT OR IGNORE INTO list_words (list_id, word_id, position, added_at)
  SELECT list_id, id, source_order, created_at FROM words WHERE list_id IS NOT NULL;
