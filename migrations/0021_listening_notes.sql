-- Listening, step 2 (shared/listening.ts): a question's notes from its file
-- (the sentence that decides it, and why each other answer is a trap), as
-- JSON; and whether its answer was told by you, from the video, so a newer
-- file doesn't replace it.
ALTER TABLE listening_questions ADD COLUMN notes TEXT;
ALTER TABLE listening_questions ADD COLUMN answer_told INTEGER NOT NULL DEFAULT 0;
-- Every answer known so far was told from the video: the files had none.
UPDATE listening_questions SET answer_told = 1 WHERE answer IS NOT NULL;
