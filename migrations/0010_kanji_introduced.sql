-- Kanji learning path, phase 2 (shared/kanjiCourse.ts): when a kanji's batch
-- introduction was finished, or you marked it known ("I know these"). A kanji
-- in two courses is introduced once. NULL: not introduced yet.
ALTER TABLE kanji ADD COLUMN introduced_at TEXT;
