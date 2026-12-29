-- Listening, step 2 (shared/listening.ts): a question's words from its file
-- (written form and reading, as JSON), to add to a list after you answer.
ALTER TABLE listening_questions ADD COLUMN words TEXT;
