-- Reading manga and books (Mikita, 29 Dec 2026; shared/reading.ts): a
-- chapter's companion, page by page and bubble by bubble, read beside your
-- own paper copy. It comes from a file prepared ahead, not from the
-- repository (it's public); no pictures of pages are kept.
CREATE TABLE reading_chapters (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('manga', 'book')),
  work TEXT NOT NULL,
  volume INTEGER,
  chapter INTEGER NOT NULL,
  title TEXT NOT NULL,
  at_page INTEGER NOT NULL DEFAULT 0, -- the page you're on, from 0
  finished_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX reading_chapters_identity ON reading_chapters (work, IFNULL(volume, 0), chapter);

-- A chapter's pages, in order, with the book's page numbers.
CREATE TABLE reading_pages (
  chapter_id INTEGER NOT NULL REFERENCES reading_chapters (id),
  page INTEGER NOT NULL,              -- from 0, in the chapter
  label TEXT,                         -- the book's page number
  PRIMARY KEY (chapter_id, page)
);

-- A bubble or caption: its text with readings in brackets, its translation,
-- and its words and grammar notes as JSON (as the file gives them).
CREATE TABLE reading_bubbles (
  chapter_id INTEGER NOT NULL,
  page INTEGER NOT NULL,
  position INTEGER NOT NULL,          -- from 0, in reading order
  text TEXT NOT NULL,
  translation TEXT NOT NULL,
  words TEXT,
  grammar TEXT,
  PRIMARY KEY (chapter_id, page, position),
  FOREIGN KEY (chapter_id, page) REFERENCES reading_pages (chapter_id, page)
);
