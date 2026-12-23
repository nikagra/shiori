-- JLPT-style listening (Mikita, 22 Dec 2026; shared/listening.ts): practice
-- tests from YouTube, played a question at a time. A test is one video; each
-- question is a stretch of it (start to end, in seconds) with how many answers
-- there are, the right one when known, and what was said. The text comes from
-- a file you add, not from the repository (it's public).
CREATE TABLE listening_tests (
  id INTEGER PRIMARY KEY,
  level TEXT NOT NULL,
  title TEXT NOT NULL,
  video_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE listening_questions (
  id INTEGER PRIMARY KEY,
  test_id INTEGER NOT NULL REFERENCES listening_tests (id),
  part INTEGER NOT NULL CHECK (part BETWEEN 1 AND 4),
  number INTEGER NOT NULL,
  start_s REAL NOT NULL,
  end_s REAL NOT NULL,
  options INTEGER NOT NULL CHECK (options BETWEEN 2 AND 4),
  answer INTEGER,                    -- 1-based; NULL until known
  transcript TEXT NOT NULL,
  UNIQUE (test_id, part, number)
);

-- Your first answer to each question: the one that counts, as in the exam.
CREATE TABLE listening_answers (
  question_id INTEGER PRIMARY KEY REFERENCES listening_questions (id),
  picked INTEGER NOT NULL,
  answered_at TEXT NOT NULL
);
CREATE INDEX listening_answers_at ON listening_answers (answered_at);
