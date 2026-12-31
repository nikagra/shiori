-- Listening, step 3 (shared/listening.ts): a whole test as in the exam, every
-- two weeks or so, from a test not heard yet. Each question plays once and
-- its answer is picked in the pause after it, as in the exam; no answer in
-- time is kept as none (picked NULL). Answers given also count as the
-- question's first answer (listening_answers).
CREATE TABLE listening_exams (
  id INTEGER PRIMARY KEY,
  test_id INTEGER NOT NULL UNIQUE REFERENCES listening_tests (id),
  started_at TEXT NOT NULL,
  finished_at TEXT
);

CREATE TABLE listening_exam_answers (
  exam_id INTEGER NOT NULL REFERENCES listening_exams (id),
  question_id INTEGER NOT NULL REFERENCES listening_questions (id),
  picked INTEGER,
  answered_at TEXT NOT NULL,
  PRIMARY KEY (exam_id, question_id)
);

-- One exam going on at a time.
CREATE UNIQUE INDEX listening_exams_one_going ON listening_exams (finished_at IS NULL) WHERE finished_at IS NULL;
