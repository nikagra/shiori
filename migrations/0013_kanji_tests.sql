-- Kanji tests with a scope (kanji learning path, phase 3b; Mikita, 8 Dec
-- 2026): a test is a name, a date and the lessons of one course it covers.
-- A lesson test covers one or two lessons; a summary test a whole course or
-- a range of it. Test practice prepares for one; Home counts down to the
-- nearest. `lessons` is a JSON array of lesson ids (a deleted lesson's id is
-- left out when read).
CREATE TABLE kanji_tests (
  id INTEGER PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES kanji_courses (id),
  name TEXT NOT NULL,
  date TEXT,                         -- "2026-12-16", or NULL
  lessons TEXT NOT NULL,             -- JSON array of kanji_lessons ids
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- The test date kept with test practice until now becomes a test of its
-- course's every lesson (the first course when none, or a deleted one, is
-- set). shared/backup.ts repeats this for older backups (a test checks).
INSERT INTO kanji_tests (course_id, name, date, lessons, created_at, updated_at)
  SELECT c.id, c.name || ' test', json_extract(s.value, '$.date'),
         (SELECT json_group_array(id) FROM (SELECT id FROM kanji_lessons WHERE course_id = c.id ORDER BY position)),
         strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  FROM settings s JOIN kanji_courses c
    ON c.id = IFNULL((SELECT id FROM kanji_courses WHERE id = json_extract(s.value, '$.courseId')),
                     (SELECT id FROM kanji_courses ORDER BY position, id LIMIT 1))
  WHERE s.key = 'kanji_test' AND json_extract(s.value, '$.date') IS NOT NULL;
