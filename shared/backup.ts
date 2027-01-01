// The backup file: every table, row for row, as JSON. The download button and
// the nightly copy write it; scripts/backup-to-sql.ts turns it back into SQL to
// load into a fresh database. Node runs that script directly, so an import here
// names its file in full (.ts) and brings in no others.

import { MY_PAIRS_SENTENCES } from './pairSentences.ts';

/** Tables in an order that satisfies the foreign keys when loading. */
export const BACKUP_TABLES = [
  'lists',
  'words',
  'list_words',
  'pages',
  'page_words',
  'cards',
  'review_log',
  'settings',
  'kanji_hints',
  'kanji',
  'kanji_practice',
  'kanji_courses',
  'kanji_lessons',
  'kanji_lesson_kanji',
  'kanji_lesson_words',
  'kanji_cards',
  'kanji_review_log',
  'kanji_readings',
  'kanji_tests',
  'pair_sets',
  'pairs',
  'pair_set_pairs',
  'pair_sentences',
  'pair_cards',
  'pair_review_log',
  'pair_practice',
  'listening_tests',
  'listening_questions',
  'listening_answers',
  'listening_exams',
  'listening_exam_answers',
  'reading_chapters',
  'reading_pages',
  'reading_bubbles',
  'grammar_states',
] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

/** The kanji course tables (0009): a database starts with one course in them. */
const COURSE_TABLES: readonly BackupTable[] = ['kanji_courses', 'kanji_lessons', 'kanji_lesson_kanji', 'kanji_lesson_words'];

/** The pair tables (0014): a database starts with Mikita's 53 pairs in them. */
const PAIR_TABLES: readonly BackupTable[] = ['pair_sets', 'pairs', 'pair_set_pairs', 'pair_sentences'];

/** The migration that added each table: a backup from before it has no rows for it. */
export const TABLE_SINCE: Record<BackupTable, string> = {
  lists: '0003_lists',
  words: '0001_init',
  list_words: '0011_list_words',
  pages: '0001_init',
  page_words: '0001_init',
  cards: '0001_init',
  review_log: '0001_init',
  settings: '0002_furigana',
  kanji_hints: '0002_furigana',
  kanji: '0007_kanji',
  kanji_practice: '0008_kanji_test',
  kanji_courses: '0009_kanji_courses',
  kanji_lessons: '0009_kanji_courses',
  kanji_lesson_kanji: '0009_kanji_courses',
  kanji_lesson_words: '0009_kanji_courses',
  kanji_cards: '0012_kanji_cards',
  kanji_review_log: '0012_kanji_cards',
  kanji_readings: '0012_kanji_cards',
  kanji_tests: '0013_kanji_tests',
  pair_sets: '0014_pairs',
  pairs: '0014_pairs',
  pair_set_pairs: '0014_pairs',
  pair_sentences: '0014_pairs',
  pair_cards: '0016_pair_cards',
  pair_review_log: '0016_pair_cards',
  pair_practice: '0017_pair_practice',
  listening_tests: '0019_listening',
  listening_questions: '0019_listening',
  listening_answers: '0019_listening',
  listening_exams: '0024_listening_exams',
  listening_exam_answers: '0024_listening_exams',
  reading_chapters: '0023_reading',
  reading_pages: '0023_reading',
  reading_bubbles: '0023_reading',
  grammar_states: '0025_grammar',
};

/** The latest migration the backup's rows fit. A test keeps it in step with migrations/. */
export const BACKUP_SCHEMA = '0025_grammar';

/**
 * The end of migrations/0003_lists.sql, word for word (a test checks): makes
 * the starting lists and one per import label, then puts every word and page
 * without a list on its list. Loading a backup from before lists runs it too.
 */
export const LISTS_FROM_LABELS = `INSERT OR IGNORE INTO lists (name, created_at, updated_at) VALUES
  ('Manga', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Books', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('School', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Other', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
INSERT OR IGNORE INTO lists (name, created_at, updated_at)
  SELECT TRIM(source_list), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  FROM words WHERE TRIM(IFNULL(source_list, '')) != '' GROUP BY TRIM(source_list) ORDER BY MIN(source_order);
UPDATE words SET list_id = (SELECT id FROM lists WHERE name = IFNULL(NULLIF(TRIM(words.source_list), ''), 'Other'))
  WHERE list_id IS NULL;
UPDATE pages SET list_id = (
    SELECT w.list_id FROM page_words pw JOIN words w ON w.id = pw.word_id
    WHERE pw.page_id = pages.id GROUP BY w.list_id ORDER BY COUNT(*) DESC, MIN(pw.position) LIMIT 1
  ) WHERE list_id IS NULL;`;

/**
 * The end of migrations/0006_leeches.sql, word for word (a test checks):
 * words in review that already lapsed LEECH_LAPSES times become leeches.
 * Loading a backup from before leeches runs it too.
 */
export const OLD_LEECHES = `UPDATE words SET leech_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE status = 'graduated' AND id IN (SELECT word_id FROM cards WHERE lapses >= 4);`;

/**
 * The end of migrations/0011_list_words.sql, word for word (a test checks):
 * every word starts in the one list it was in. Loading a backup from before
 * a word could be in several lists runs it too.
 */
export const LIST_MEMBERS = `INSERT OR IGNORE INTO list_words (list_id, word_id, position, added_at)
  SELECT list_id, id, source_order, created_at FROM words WHERE list_id IS NOT NULL;`;

/**
 * The end of migrations/0013_kanji_tests.sql, word for word (a test checks):
 * the test date kept in settings until then becomes a test of its course.
 */
export const TESTS_FROM_DATE = `INSERT INTO kanji_tests (course_id, name, date, lessons, created_at, updated_at)
  SELECT c.id, c.name || ' test', json_extract(s.value, '$.date'),
         (SELECT json_group_array(id) FROM (SELECT id FROM kanji_lessons WHERE course_id = c.id ORDER BY position)),
         strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  FROM settings s JOIN kanji_courses c
    ON c.id = IFNULL((SELECT id FROM kanji_courses WHERE id = json_extract(s.value, '$.courseId')),
                     (SELECT id FROM kanji_courses ORDER BY position, id LIMIT 1))
  WHERE s.key = 'kanji_test' AND json_extract(s.value, '$.date') IS NOT NULL;`;

export const BACKUP_FORMAT = 1;

/** How long the nightly copies are kept (worker/backup.ts). */
export const KEEP_DAYS = 30;

export type BackupValue = string | number | null;
export type BackupRow = Record<string, BackupValue>;

export interface Backup {
  app: 'shiori';
  format: typeof BACKUP_FORMAT;
  schema: string;
  exportedAt: string;
  tables: Record<BackupTable, BackupRow[]>;
}

/** "2026-10-25" from an ISO time, for file names. */
export const backupDate = (exportedAt: string) => exportedAt.slice(0, 10);

export const backupFileName = (exportedAt: string) => `shiori-backup-${backupDate(exportedAt)}.json`;

/** The date in a name made by backupFileName, or null for any other name. */
export const dateOfBackupFile = (name: string) => /^shiori-backup-(\d{4}-\d{2}-\d{2})\.json$/.exec(name)?.[1] ?? null;

export interface NightlyStatus {
  latest: { date: string; savedAt: string; size: number } | null;
  count: number;
}

/** A copy is saved every night, so one older than a day and a half means runs are failing. */
export const nightlyIsStale = (savedAt: string, now: Date) => now.getTime() - new Date(savedAt).getTime() > 36 * 3_600_000;

/**
 * Whether a backup fits a checkout with these migration files: an error if the
 * backup comes from a migration this code doesn't have, a note if it is older.
 */
export function schemaCheck(schema: string, migrationFiles: string[]): { error?: string; note?: string } {
  const names = migrationFiles.filter((f) => f.endsWith('.sql')).map((f) => f.slice(0, -4)).sort();
  if (!names.includes(schema)) return { error: `the backup is from migration ${schema}, which this code doesn't have; update the code first` };
  if (schema !== names.at(-1)) return { note: `the backup is from migration ${schema}; tables and columns added since then start empty or with their defaults` };
  return {};
}

export class BackupError extends Error {}

const COLUMN = /^[a-z_]+$/;

/** Checks a parsed backup file before anything is built from it. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('not a JSON file');
  }
  const b = data as Partial<Backup> | null;
  if (!b || b.app !== 'shiori') throw new BackupError('not a Shiori backup');
  if (b.format !== BACKUP_FORMAT) throw new BackupError(`unsupported backup format ${String(b.format)}`);
  if (typeof b.schema !== 'string' || typeof b.exportedAt !== 'string') throw new BackupError('missing schema or exportedAt');
  if (!b.tables || typeof b.tables !== 'object') throw new BackupError('missing tables');
  for (const name of Object.keys(b.tables)) {
    if (!(BACKUP_TABLES as readonly string[]).includes(name)) throw new BackupError(`unknown table ${name}`);
  }
  for (const table of BACKUP_TABLES) {
    // Migration names sort in order, so an older backup simply lacks the newer tables.
    if (b.tables[table] === undefined && b.schema < TABLE_SINCE[table]) b.tables[table] = [];
    const rows = b.tables[table];
    if (!Array.isArray(rows)) throw new BackupError(`missing table ${table}`);
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new BackupError(`bad row in ${table}`);
      for (const [col, value] of Object.entries(row)) {
        if (!COLUMN.test(col)) throw new BackupError(`bad column name in ${table}: ${col}`);
        if (value !== null && typeof value !== 'string' && typeof value !== 'number') throw new BackupError(`bad value in ${table}.${col}`);
        if (typeof value === 'number' && !Number.isFinite(value)) throw new BackupError(`bad number in ${table}.${col}`);
      }
    }
  }
  return b as Backup;
}

function literal(value: BackupValue): string {
  if (value === null) return 'NULL';
  if (typeof value === 'number') return String(value);
  return `'${value.replaceAll("'", "''")}'`;
}

/**
 * One INSERT per row, parents before children, for `wrangler d1 execute --file`
 * on a database that has the migrations applied. With `replace`, it first
 * deletes every row, children before parents, so it can load over old data.
 */
export function backupToSql(backup: Backup, { replace = false } = {}): string {
  const lines = [`-- Shiori backup from ${backup.exportedAt}, schema ${backup.schema}`];
  // A migrated database starts with the default lists and the Sakura N4
  // course. A backup with courses brings its own; one from before them keeps
  // the courses and lessons already there (on a fresh database, the starting
  // course), without word links or a list, as its words and lists replace
  // them.
  const hasCourses = backup.schema >= TABLE_SINCE.kanji_courses || backup.tables.kanji_courses.length > 0;
  const keepCourse = ['UPDATE kanji_courses SET list_id = NULL;'];
  // The same for pairs: a backup from before them keeps the starting pairs.
  const hasPairs = backup.schema >= TABLE_SINCE.pairs || backup.tables.pairs.length > 0;
  // Pair cards go before their pairs: a database could have some from before.
  const clearPairs = ['pair_practice', 'pair_review_log', 'pair_cards', ...[...PAIR_TABLES].reverse()].map((t) => `DELETE FROM ${t};`);
  if (replace) {
    for (const table of [...BACKUP_TABLES].reverse()) {
      if (PAIR_TABLES.includes(table)) {
        if (hasPairs) lines.push(`DELETE FROM ${table};`);
      } else if (hasCourses || !COURSE_TABLES.includes(table)) lines.push(`DELETE FROM ${table};`);
      else if (table === 'kanji_lesson_words') lines.push(`DELETE FROM ${table};`);
    }
    if (!hasCourses) lines.splice(1, 0, ...keepCourse);
    // The starting pairs stay, but their review went with the cards: learned again from the start.
    if (!hasPairs) lines.push('UPDATE pairs SET introduced_at = NULL;');
  } else {
    if (hasCourses) lines.push('DELETE FROM kanji_tests;', 'DELETE FROM kanji_lesson_words;', 'DELETE FROM kanji_lesson_kanji;', 'DELETE FROM kanji_lessons;', 'DELETE FROM kanji_courses;');
    else lines.push(...keepCourse);
    if (backup.schema >= TABLE_SINCE.lists) lines.push('DELETE FROM lists;');
    if (hasPairs) lines.push(...clearPairs);
  }
  for (const table of BACKUP_TABLES) {
    for (const row of backup.tables[table]) {
      const cols = Object.keys(row);
      lines.push(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => literal(row[c])).join(', ')});`);
    }
  }
  if (backup.schema < TABLE_SINCE.lists) lines.push('-- From before lists: give every word and page its list.', LISTS_FROM_LABELS);
  if (backup.schema < '0006_leeches') lines.push('-- From before leeches: flag the words that already are.', OLD_LEECHES);
  if (backup.schema < TABLE_SINCE.list_words) lines.push('-- From before a word could be in several lists: each in its own list.', LIST_MEMBERS);
  if (backup.schema < TABLE_SINCE.kanji_tests) lines.push('-- From before tests with a scope: the test date becomes a test of its course.', TESTS_FROM_DATE);
  if (backup.schema < '0018_my_pairs_sentences') lines.push('-- From before the starting pairs had test sentences.', MY_PAIRS_SENTENCES);
  return lines.join('\n') + '\n';
}
