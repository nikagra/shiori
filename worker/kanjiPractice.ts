import { isQuestionKey, type KanjiTestSettings, type QuestionStats } from '../shared/kanjiTest';
import { AppError, inList, iso, toWord, type Word, type WordRow } from './db';
import { kanjiParam } from './kanjiPages';
import { getListRow } from './lists';

// Kanji test settings, introductions and practice answers (the screen's data: kanjiTest.ts).

/** The list kanji questions come from when the course has none: the first with "kanji" in its name. */
const DEFAULT_TEST_LIST = /kanji/i;

/**
 * The course practised (by default the first one), and the list its words
 * come from (the course's own; before courses, the one saved here or the
 * first with "kanji" in its name). Test dates are tests of their own
 * (kanji_tests, worker/kanjiTests.ts).
 */
export async function kanjiTestSettings(db: D1Database): Promise<KanjiTestSettings> {
  const [saved, courses, lists] = await db.batch<Record<string, unknown>>([
    db.prepare("SELECT value FROM settings WHERE key = 'kanji_test'"),
    db.prepare('SELECT id, list_id FROM kanji_courses ORDER BY position, id'),
    db.prepare('SELECT id, name FROM lists ORDER BY id'),
  ]);
  const value = saved.results[0] as { value: string } | undefined;
  const stored = value ? (JSON.parse(value.value) as { courseId?: number; listId?: number }) : {};
  const all = courses.results as { id: number; list_id: number | null }[];
  const course = all.find((c) => c.id === stored.courseId) ?? all[0] ?? null;
  const listRows = lists.results as { id: number; name: string }[];
  const legacy = listRows.find((l) => l.id === stored.listId)?.id ?? null;
  return {
    courseId: course?.id ?? null,
    listId: course?.list_id ?? legacy ?? listRows.find((l) => DEFAULT_TEST_LIST.test(l.name))?.id ?? null,
  };
}

/** Changes the course or its word list; the rest stays. */
export async function setKanjiTestSettings(db: D1Database, input: Partial<Record<keyof KanjiTestSettings, unknown>> | null, now: Date): Promise<KanjiTestSettings> {
  if (input === null || typeof input !== 'object' || (input.listId === undefined && input.courseId === undefined)) {
    throw new AppError(400, 'send courseId or listId');
  }
  const settings = await kanjiTestSettings(db);
  const stmts: D1PreparedStatement[] = [];
  if (input.courseId !== undefined) {
    if (!Number.isInteger(input.courseId)) throw new AppError(400, 'courseId must be a course id');
    if (!(await db.prepare('SELECT 1 FROM kanji_courses WHERE id = ?').bind(input.courseId).first())) throw new AppError(404, 'course not found');
    settings.courseId = input.courseId as number;
  }
  if (input.listId !== undefined) {
    if (typeof input.listId !== 'number') throw new AppError(400, 'listId must be a list id');
    await getListRow(db, input.listId);
    settings.listId = input.listId;
    // The words come from the course's own list.
    if (settings.courseId !== null) stmts.push(db.prepare('UPDATE kanji_courses SET list_id = ?, updated_at = ? WHERE id = ?').bind(input.listId, iso(now), settings.courseId));
  }
  // A course without a list (a backup from before courses was restored)
  // takes the list saved here, so it isn't lost once only the course is kept.
  if (settings.courseId !== null && settings.listId !== null && input.listId === undefined) {
    stmts.push(db.prepare('UPDATE kanji_courses SET list_id = ?, updated_at = ? WHERE id = ? AND list_id IS NULL AND EXISTS (SELECT 1 FROM lists WHERE id = ?)').bind(settings.listId, iso(now), settings.courseId, settings.listId));
  }
  const stored = { courseId: settings.courseId, ...(settings.courseId === null && { listId: settings.listId }) };
  stmts.push(
    db
      .prepare("INSERT INTO settings (key, value, updated_at) VALUES ('kanji_test', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
      .bind(JSON.stringify(stored), iso(now)),
  );
  await db.batch(stmts);
  return kanjiTestSettings(db);
}

/** The test kanji you put off for later. */
export async function laterKanji(db: D1Database): Promise<string[]> {
  const rows = await db.prepare('SELECT literal FROM kanji WHERE later = 1 ORDER BY literal').all<{ literal: string }>();
  return rows.results.map((r) => r.literal);
}

/** Puts kanji off for later, or back to now. */
export async function setKanjiLater(db: D1Database, literals: unknown, later: unknown, now: Date): Promise<string[]> {
  if (!Array.isArray(literals) || literals.length === 0 || literals.length > 200) throw new AppError(400, 'kanji must list 1–200 kanji');
  if (typeof later !== 'boolean') throw new AppError(400, 'later must be true or false');
  const chars = literals.map((l) => kanjiParam(typeof l === 'string' ? l : undefined));
  await db.batch(
    chars.map((c) =>
      db
        .prepare(
          `INSERT INTO kanji (literal, later, created_at, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT (literal) DO UPDATE SET later = excluded.later, updated_at = excluded.updated_at`,
        )
        .bind(c, later ? 1 : 0, iso(now), iso(now)),
    ),
  );
  return laterKanji(db);
}

/** Of these kanji, the ones introduced (a batch finished, or marked known). */
export async function introducedKanji(db: D1Database, literals: readonly string[]): Promise<Set<string>> {
  if (!literals.length) return new Set();
  const rows = await db
    // One JSON value, not a variable per kanji: a course has hundreds, and D1 binds at most 100.
    .prepare('SELECT literal FROM kanji WHERE introduced_at IS NOT NULL AND literal IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(literals))
    .all<{ literal: string }>();
  return new Set(rows.results.map((r) => r.literal));
}

/** Marks kanji introduced (a batch's check passed, or "I know these"), or not yet. A kanji introduced earlier keeps its first date. */
export async function setKanjiIntroduced(db: D1Database, literals: unknown, introduced: unknown, now: Date): Promise<void> {
  if (!Array.isArray(literals) || literals.length === 0 || literals.length > 200) throw new AppError(400, 'kanji must list 1–200 kanji');
  if (typeof introduced !== 'boolean') throw new AppError(400, 'introduced must be true or false');
  const chars = literals.map((l) => kanjiParam(typeof l === 'string' ? l : undefined));
  await db.batch(
    chars.map((c) =>
      db
        .prepare(
          `INSERT INTO kanji (literal, introduced_at, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)
           ON CONFLICT (literal) DO UPDATE SET introduced_at = CASE WHEN ?2 IS NULL THEN NULL ELSE IFNULL(introduced_at, ?2) END, updated_at = ?3`,
        )
        .bind(c, introduced ? iso(now) : null, iso(now)),
    ),
  );
}

/**
 * The words kanji questions can ask about: those in `listId` written with
 * kanji, and those linked to a lesson of the course wherever they are (not
 * the ones you set aside), in list order, each with the course's lessons it's
 * linked to.
 */
export async function kanjiTestWords(db: D1Database, listId: number | null, courseId: number | null): Promise<(Word & { lessons: number[] })[]> {
  const rows = await db
    .prepare(
      `SELECT w.*, (SELECT group_concat(lw.lesson_id) FROM kanji_lesson_words lw JOIN kanji_lessons kl ON kl.id = lw.lesson_id
                    WHERE lw.word_id = w.id AND kl.course_id = ?2) AS lesson_ids
       FROM words w WHERE w.kanji IS NOT NULL AND w.kanji != '' AND w.status != 'ignored'
       AND (${inList('w.id', '?1')} OR EXISTS (SELECT 1 FROM kanji_lesson_words lw JOIN kanji_lessons kl ON kl.id = lw.lesson_id WHERE lw.word_id = w.id AND kl.course_id = ?2))
       ORDER BY w.source_order`,
    )
    .bind(listId, courseId)
    .all<WordRow & { lesson_ids: string | null }>();
  return rows.results.map((r) => ({ ...toWord(r), lessons: r.lesson_ids ? r.lesson_ids.split(',').map(Number) : [] }));
}

/** Every word of yours written with kanji, for the other words a look-alike question offers. */
export async function kanjiSpellings(db: D1Database): Promise<{ kanji: string; kana: string; coreMeaning: string }[]> {
  const rows = await db
    .prepare("SELECT kanji, kana, core_meaning AS coreMeaning FROM words WHERE kanji IS NOT NULL AND kanji != '' AND status != 'ignored'")
    .all<{ kanji: string; kana: string; coreMeaning: string }>();
  return rows.results;
}

/** Each practice question's misses and rights. */
export async function kanjiPracticeStats(db: D1Database): Promise<QuestionStats> {
  const rows = await db.prepare('SELECT question, misses, rights FROM kanji_practice').all<{ question: string; misses: number; rights: number }>();
  return Object.fromEntries(rows.results.map((r) => [r.question, { misses: r.misses, rights: r.rights }]));
}

/** Counts an answer to a practice question. */
export async function recordKanjiAnswer(db: D1Database, question: unknown, right: unknown, now: Date): Promise<void> {
  if (!isQuestionKey(question)) throw new AppError(400, 'question must be a question key');
  if (typeof right !== 'boolean') throw new AppError(400, 'right must be true or false');
  await db
    .prepare(
      `INSERT INTO kanji_practice (question, misses, rights, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (question) DO UPDATE SET misses = misses + excluded.misses, rights = rights + excluded.rights, updated_at = excluded.updated_at`,
    )
    .bind(question, right ? 0 : 1, right ? 1 : 0, iso(now))
    .run();
}
