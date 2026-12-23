import { isKanjiCharacter } from '../shared/furigana';
import { lessonFor, lessonsUsing, nextBatch, MAX_COURSE_TEXT, MAX_LESSON_KANJI, MAX_LINKS, type CourseKanji, type CourseSummary, type LessonRef, type LessonSummary } from '../shared/kanjiCourse';
import { AppError, cleanText, inList, iso, isUniqueViolation, toWord, type Word, type WordRow } from './db';
import type { KanjiWord } from './kanjiPages';
import { getListRow } from './lists';

// Kanji courses and their lessons (shared/kanjiCourse.ts; migration
// 0009_kanji_courses). Each change here is one D1 batch; an import into a
// lesson (linkImported) runs after the import's own batches.

const text = (value: unknown, what: string, required: boolean) => cleanText(value, what, MAX_COURSE_TEXT, required);

/** A request body that must be an object (a null or a list is refused). */
export function fields<T extends object>(input: unknown): Partial<Record<keyof T, unknown>> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError(400, 'send the fields as an object');
  return input as Partial<Record<keyof T, unknown>>;
}

interface LessonRow {
  id: number;
  course_id: number;
  course_name: string;
  position: number;
  label: string;
  title: string;
  group_label: string | null;
}

const LESSON_SQL = `SELECT kl.id, kl.course_id, c.name AS course_name, kl.position, kl.label, kl.title, kl.group_label
  FROM kanji_lessons kl JOIN kanji_courses c ON c.id = kl.course_id`;

const toRef = (r: LessonRow): LessonRef => ({ id: r.id, courseId: r.course_id, courseName: r.course_name, label: r.label, title: r.title });

// ---------------------------------------------------------------- courses

/** Every course with its lessons in order, each with its kanji and how many words are linked. */
export async function listCourses(db: D1Database): Promise<CourseSummary[]> {
  const [courses, lessons, kanji, words] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT c.id, c.name, c.list_id, l.name AS list_name FROM kanji_courses c LEFT JOIN lists l ON l.id = c.list_id ORDER BY c.position, c.id'),
    db.prepare('SELECT id, course_id, label, title, group_label FROM kanji_lessons ORDER BY position, id'),
    db.prepare(
      `SELECT lk.lesson_id, lk.literal, k.introduced_at IS NOT NULL AS introduced
       FROM kanji_lesson_kanji lk LEFT JOIN kanji k ON k.literal = lk.literal ORDER BY lk.lesson_id, lk.position`,
    ),
    db.prepare('SELECT lesson_id, COUNT(*) AS n FROM kanji_lesson_words GROUP BY lesson_id'),
  ]);
  const kanjiOf = new Map<number, { literal: string; introduced: boolean }[]>();
  for (const r of kanji.results as { lesson_id: number; literal: string; introduced: number }[]) {
    const all = kanjiOf.get(r.lesson_id) ?? [];
    all.push({ literal: r.literal, introduced: Boolean(r.introduced) });
    kanjiOf.set(r.lesson_id, all);
  }
  const wordsOf = new Map((words.results as { lesson_id: number; n: number }[]).map((r) => [r.lesson_id, r.n]));
  const lessonRows = lessons.results as { id: number; course_id: number; label: string; title: string; group_label: string | null }[];
  return (courses.results as { id: number; name: string; list_id: number | null; list_name: string | null }[]).map((c) => ({
    id: c.id,
    name: c.name,
    listId: c.list_id,
    listName: c.list_name,
    lessons: lessonRows
      .filter((l) => l.course_id === c.id)
      .map(
        (l): LessonSummary => {
          const kanji = kanjiOf.get(l.id) ?? [];
          return {
            id: l.id,
            label: l.label,
            title: l.title,
            group: l.group_label,
            kanji: kanji.map((k) => k.literal).join(''),
            words: wordsOf.get(l.id) ?? 0,
            introduced: kanji.filter((k) => k.introduced).length,
            nextBatch: nextBatch(kanji),
          };
        },
      ),
  }));
}

export async function courseExists(db: D1Database, id: unknown) {
  if (!Number.isInteger(id)) throw new AppError(400, 'courseId must be a course id');
  const row = await db.prepare('SELECT id FROM kanji_courses WHERE id = ?').bind(id).first();
  if (!row) throw new AppError(404, 'course not found');
}

async function checkList(db: D1Database, listId: unknown): Promise<number | null> {
  if (listId === null) return null;
  if (typeof listId !== 'number' || !Number.isInteger(listId)) throw new AppError(400, 'listId must be a list id or null');
  await getListRow(db, listId);
  return listId;
}

const courseNameTaken = (e: unknown) => isUniqueViolation(e) && new AppError(409, 'there is already a course with that name');

export async function createCourse(db: D1Database, body: unknown, now: Date): Promise<{ id: number }> {
  const input = fields<{ name: string; listId: number }>(body);
  const name = text(input.name, 'a course name', true);
  const listId = await checkList(db, input.listId ?? null);
  try {
    const row = await db
      .prepare(
        `INSERT INTO kanji_courses (name, list_id, position, created_at, updated_at)
         VALUES (?, ?, (SELECT IFNULL(MAX(position), 0) + 1 FROM kanji_courses), ?, ?) RETURNING id`,
      )
      .bind(name, listId, iso(now), iso(now))
      .first<{ id: number }>();
    return { id: row!.id };
  } catch (e) {
    throw courseNameTaken(e) || e;
  }
}

export async function updateCourse(db: D1Database, id: number, body: unknown, now: Date): Promise<void> {
  const input = fields<{ name: string; listId: number }>(body);
  await courseExists(db, id);
  const sets: string[] = [];
  const values: unknown[] = [];
  if (input.name !== undefined) sets.push('name = ?'), values.push(text(input.name, 'a course name', true));
  if (input.listId !== undefined) sets.push('list_id = ?'), values.push(await checkList(db, input.listId));
  if (!sets.length) throw new AppError(400, 'send name or listId');
  try {
    await db.prepare(`UPDATE kanji_courses SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).bind(...values, iso(now), id).run();
  } catch (e) {
    throw courseNameTaken(e) || e;
  }
}

/** Deletes a course with its lessons, links and tests. The words stay in their lists. */
export async function deleteCourse(db: D1Database, id: number): Promise<void> {
  await courseExists(db, id);
  await db.batch([
    db.prepare('DELETE FROM kanji_tests WHERE course_id = ?').bind(id),
    db.prepare('DELETE FROM kanji_lesson_words WHERE lesson_id IN (SELECT id FROM kanji_lessons WHERE course_id = ?)').bind(id),
    db.prepare('DELETE FROM kanji_lesson_kanji WHERE course_id = ?').bind(id),
    db.prepare('DELETE FROM kanji_lessons WHERE course_id = ?').bind(id),
    db.prepare('DELETE FROM kanji_courses WHERE id = ?').bind(id),
  ]);
}

// ---------------------------------------------------------------- lessons

async function lessonRow(db: D1Database, id: number): Promise<LessonRow> {
  const row = await db.prepare(`${LESSON_SQL} WHERE kl.id = ?`).bind(id).first<LessonRow>();
  if (!row) throw new AppError(404, 'lesson not found');
  return row;
}

const labelTaken = (e: unknown) => isUniqueViolation(e) && new AppError(409, 'the course already has a lesson with that number');

export interface LessonInput {
  label?: unknown;
  title?: unknown;
  group?: unknown;
}

/** Adds a lesson at the end of a course. */
export async function createLesson(db: D1Database, courseId: number, body: unknown, now: Date): Promise<{ id: number }> {
  const input: LessonInput = fields<LessonInput>(body);
  await courseExists(db, courseId);
  const label = text(input.label, 'a lesson number', true);
  const group = text(input.group, 'a group', false) || null;
  try {
    const row = await db
      .prepare(
        `INSERT INTO kanji_lessons (course_id, position, label, title, group_label, created_at, updated_at)
         VALUES (?, (SELECT IFNULL(MAX(position), 0) + 1 FROM kanji_lessons WHERE course_id = ?), ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(courseId, courseId, label, text(input.title, 'a title', false), group, iso(now), iso(now))
      .first<{ id: number }>();
    return { id: row!.id };
  } catch (e) {
    throw labelTaken(e) || e;
  }
}

/** A lesson's kanji from text: kanji only, each once. */
function lessonKanji(value: unknown): string[] {
  if (typeof value !== 'string') throw new AppError(400, 'kanji must be text');
  const chars = [...value.replace(/\s/g, '')];
  if (chars.some((c) => !isKanjiCharacter(c))) throw new AppError(400, 'kanji must list kanji only');
  const unique = [...new Set(chars)];
  if (unique.length > MAX_LESSON_KANJI) throw new AppError(400, `a lesson holds at most ${MAX_LESSON_KANJI} kanji`);
  return unique;
}

/**
 * Changes a lesson's number, title, group or kanji (all of them, in order).
 * A kanji is in one lesson of a course at most. With the kanji, `was` is
 * the lesson's kanji as you last saw them: when they've changed since
 * (another device), nothing is saved, so that change isn't lost.
 */
export async function updateLesson(db: D1Database, id: number, body: unknown, now: Date): Promise<void> {
  const input: LessonInput & { kanji?: unknown; was?: unknown } = fields<LessonInput & { kanji: string; was: string }>(body);
  const lesson = await lessonRow(db, id);
  const sets: string[] = [];
  const values: unknown[] = [];
  if (input.label !== undefined) sets.push('label = ?'), values.push(text(input.label, 'a lesson number', true));
  if (input.title !== undefined) sets.push('title = ?'), values.push(text(input.title, 'a title', false));
  if (input.group !== undefined) sets.push('group_label = ?'), values.push(text(input.group, 'a group', false) || null);
  const kanji = input.kanji === undefined ? null : lessonKanji(input.kanji);
  if (!sets.length && !kanji) throw new AppError(400, 'send label, title, group or kanji');
  const stmts: D1PreparedStatement[] = [db.prepare(`UPDATE kanji_lessons SET ${[...sets, 'updated_at = ?'].join(', ')} WHERE id = ?`).bind(...values, iso(now), id)];
  if (kanji) {
    if (input.was !== undefined) {
      const current = await db.prepare('SELECT IFNULL(GROUP_CONCAT(literal, \'\'), \'\') AS kanji FROM (SELECT literal FROM kanji_lesson_kanji WHERE lesson_id = ? ORDER BY position)').bind(id).first<{ kanji: string }>();
      if (current!.kanji !== input.was) throw new AppError(409, "this lesson's kanji changed since you opened it; look again and retry");
    }
    if (kanji.length) {
      const taken = await db
        .prepare(
          `SELECT k.literal, l.label FROM kanji_lesson_kanji k JOIN kanji_lessons l ON l.id = k.lesson_id
           WHERE k.course_id = ? AND k.lesson_id != ? AND k.literal IN (${kanji.map(() => '?').join(', ')}) ORDER BY l.position`,
        )
        .bind(lesson.course_id, id, ...kanji)
        .first<{ literal: string; label: string }>();
      if (taken) throw new AppError(409, `${taken.literal} is already in lesson ${taken.label} of ${lesson.course_name}`);
    }
    stmts.push(db.prepare('DELETE FROM kanji_lesson_kanji WHERE lesson_id = ?').bind(id));
    kanji.forEach((k, i) => stmts.push(db.prepare('INSERT INTO kanji_lesson_kanji (lesson_id, course_id, literal, position) VALUES (?, ?, ?, ?)').bind(id, lesson.course_id, k, i + 1)));
  }
  try {
    await db.batch(stmts);
  } catch (e) {
    // The other device put one of the kanji in another lesson meanwhile.
    if (isUniqueViolation(e) && kanji) throw new AppError(409, 'one of these kanji is already in another lesson; reload and try again');
    throw labelTaken(e) || e;
  }
}

/**
 * Deletes a lesson and its links, and takes it out of the tests covering it
 * (a test left with none goes too): a lesson added later can get the same id.
 * Its words stay in their lists.
 */
export async function deleteLesson(db: D1Database, id: number): Promise<void> {
  const lesson = await lessonRow(db, id);
  await db.batch([
    db.prepare('UPDATE kanji_tests SET lessons = (SELECT json_group_array(value) FROM json_each(lessons) WHERE value != ?1) WHERE course_id = ?2').bind(id, lesson.course_id),
    db.prepare("DELETE FROM kanji_tests WHERE course_id = ? AND lessons = '[]'").bind(lesson.course_id),
    db.prepare('DELETE FROM kanji_lesson_words WHERE lesson_id = ?').bind(id),
    db.prepare('DELETE FROM kanji_lesson_kanji WHERE lesson_id = ?').bind(id),
    db.prepare('DELETE FROM kanji_lessons WHERE id = ?').bind(id),
  ]);
}

export interface LessonDetail extends LessonSummary {
  courseId: number;
  courseName: string;
  listId: number | null;
  listName: string | null;
  /** Its words, learned first, then on a page, waiting, to check, set aside. */
  wordList: KanjiWord[];
  /** Its kanji that are introduced, in lesson order. */
  introducedKanji: string;
}

export async function getLesson(db: D1Database, id: number): Promise<LessonDetail> {
  const lesson = await lessonRow(db, id);
  const [kanji, words, course] = await db.batch<Record<string, unknown>>([
    db
      .prepare('SELECT lk.literal, k.introduced_at IS NOT NULL AS introduced FROM kanji_lesson_kanji lk LEFT JOIN kanji k ON k.literal = lk.literal WHERE lk.lesson_id = ? ORDER BY lk.position')
      .bind(id),
    db
      .prepare(
        `SELECT w.*, l.name AS list_name FROM kanji_lesson_words lw JOIN words w ON w.id = lw.word_id LEFT JOIN lists l ON l.id = w.list_id
         WHERE lw.lesson_id = ?
         ORDER BY CASE w.status WHEN 'graduated' THEN 0 WHEN 'on_page' THEN 1 WHEN 'inbox' THEN 2 WHEN 'unverified' THEN 3 ELSE 4 END, lw.created_at, w.source_order`,
      )
      .bind(id),
    db.prepare('SELECT c.list_id, l.name AS list_name FROM kanji_courses c LEFT JOIN lists l ON l.id = c.list_id WHERE c.id = ?').bind(lesson.course_id),
  ]);
  const wordList = (words.results as unknown as (WordRow & { list_name: string | null })[]).map((r) => ({ ...toWord(r), listName: r.list_name }));
  const c = course.results[0] as { list_id: number | null; list_name: string | null };
  const kanjiRows = kanji.results as { literal: string; introduced: number }[];
  return {
    id,
    label: lesson.label,
    title: lesson.title,
    group: lesson.group_label,
    kanji: kanjiRows.map((r) => r.literal).join(''),
    words: wordList.length,
    introduced: kanjiRows.filter((r) => r.introduced).length,
    introducedKanji: kanjiRows.filter((r) => r.introduced).map((r) => r.literal).join(''),
    nextBatch: nextBatch(kanjiRows.map((r) => ({ introduced: Boolean(r.introduced) }))),
    courseId: lesson.course_id,
    courseName: lesson.course_name,
    listId: c.list_id,
    listName: c.list_name,
    wordList,
  };
}

/** The lessons a kanji is taught in (one per course at most). */
export async function lessonsOfKanji(db: D1Database, literal: string): Promise<LessonRef[]> {
  const rows = await db
    .prepare(`${LESSON_SQL} JOIN kanji_lesson_kanji k ON k.lesson_id = kl.id WHERE k.literal = ? ORDER BY c.position, c.id`)
    .bind(literal)
    .all<LessonRow>();
  return rows.results.map(toRef);
}

// ---------------------------------------------------------------- linking words

/** Every lesson with its kanji, for working out which a word can go in. */
async function allLessons(db: D1Database, courseId?: number): Promise<(LessonRef & { kanji: string; position: number })[]> {
  const [lessons, kanji] = await db.batch<Record<string, unknown>>([
    courseId === undefined
      ? db.prepare(`${LESSON_SQL} ORDER BY c.position, c.id, kl.position`)
      : db.prepare(`${LESSON_SQL} WHERE kl.course_id = ? ORDER BY kl.position`).bind(courseId),
    db.prepare('SELECT lesson_id, literal FROM kanji_lesson_kanji ORDER BY lesson_id, position'),
  ]);
  const kanjiOf = new Map<number, string>();
  for (const r of kanji.results as { lesson_id: number; literal: string }[]) kanjiOf.set(r.lesson_id, (kanjiOf.get(r.lesson_id) ?? '') + r.literal);
  return (lessons.results as unknown as LessonRow[]).map((r) => ({ ...toRef(r), kanji: kanjiOf.get(r.id) ?? '', position: r.position }));
}

/** The lessons a word is linked to, and the ones it could be (those whose kanji it's written with). */
export async function wordLessons(db: D1Database, wordId: number): Promise<{ linked: LessonRef[]; options: LessonRef[] }> {
  const word = await db.prepare('SELECT kanji FROM words WHERE id = ?').bind(wordId).first<{ kanji: string | null }>();
  if (!word) throw new AppError(404, 'word not found');
  const [lessons, linked] = await Promise.all([
    allLessons(db),
    db.prepare('SELECT lesson_id FROM kanji_lesson_words WHERE word_id = ?').bind(wordId).all<{ lesson_id: number }>(),
  ]);
  const linkedIds = new Set(linked.results.map((r) => r.lesson_id));
  const strip = ({ kanji: _k, position: _p, ...ref }: LessonRef & { kanji: string; position: number }): LessonRef => ref;
  return { linked: lessons.filter((l) => linkedIds.has(l.id)).map(strip), options: lessonsUsing(word.kanji, lessons).map(strip) };
}

/**
 * Links a word to a lesson, or takes it out (Mikita, 9 Dec: a word stays in
 * every lesson you link it to, as a class lists it in the lesson that taught
 * it). Only a lesson whose kanji it's written with takes it.
 */
export async function setWordLesson(db: D1Database, wordId: number, body: unknown, now: Date): Promise<{ linked: LessonRef[]; options: LessonRef[] }> {
  const { lessonId, linked } = fields<{ lessonId: number; linked: boolean }>(body);
  if (!Number.isInteger(lessonId)) throw new AppError(400, 'lessonId must be a lesson id');
  if (typeof linked !== 'boolean') throw new AppError(400, 'linked must be true or false');
  if (linked) {
    const { options } = await wordLessons(db, wordId);
    if (!options.some((o) => o.id === lessonId)) throw new AppError(400, "a word goes only in a lesson whose kanji it's written with");
    await linkWords(db, [{ lessonId, wordId }], now);
  } else await unlinkWord(db, lessonId as number, wordId);
  return wordLessons(db, wordId);
}

/** Links words to lessons, as checked in a proposal or imported into a lesson. Links a word already has stay. */
export async function linkWords(db: D1Database, links: unknown, now: Date): Promise<{ linked: number }> {
  const clean = cleanLinks(links);
  if (!clean.length) return { linked: 0 };
  const stmts = clean.map(({ lessonId, wordId }) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO kanji_lesson_words (lesson_id, word_id, created_at)
         SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM kanji_lessons WHERE id = ?) AND EXISTS (SELECT 1 FROM words WHERE id = ?)`,
      )
      .bind(lessonId, wordId, iso(now), lessonId, wordId),
  );
  const results = await db.batch(stmts);
  return { linked: results.reduce((n, r) => n + (r.meta.changes ?? 0), 0) };
}

export async function unlinkWord(db: D1Database, lessonId: number, wordId: number): Promise<void> {
  await unlinkWords(db, [{ lessonId, wordId }]);
}

/** Takes words out of lessons (Undo after Link words to lessons). Their other links stay. */
export async function unlinkWords(db: D1Database, links: unknown): Promise<{ unlinked: number }> {
  const clean = cleanLinks(links);
  if (!clean.length) return { unlinked: 0 };
  const results = await db.batch(clean.map(({ lessonId, wordId }) => db.prepare('DELETE FROM kanji_lesson_words WHERE lesson_id = ? AND word_id = ?').bind(lessonId, wordId)));
  return { unlinked: results.reduce((n, r) => n + (r.meta.changes ?? 0), 0) };
}

function cleanLinks(links: unknown): { lessonId: number; wordId: number }[] {
  if (!Array.isArray(links) || links.length > MAX_LINKS) throw new AppError(400, `links must list at most ${MAX_LINKS} links`);
  return links.map((l: { lessonId?: unknown; wordId?: unknown }) => {
    if (!l || !Number.isInteger(l.lessonId) || !Number.isInteger(l.wordId)) throw new AppError(400, 'each link needs a lessonId and a wordId');
    return { lessonId: l.lessonId as number, wordId: l.wordId as number };
  });
}

export interface LessonProposal {
  word: Word;
  lesson: LessonRef;
}

/**
 * For "Link to kanji lessons" on a list: each of its words not linked to a
 * lesson of the course yet, with the lesson its kanji point to (lessonFor);
 * and the words written with none of the course's kanji, left out.
 */
export async function lessonProposals(db: D1Database, listId: number, courseId: number): Promise<{ proposals: LessonProposal[]; skipped: Word[] }> {
  await getListRow(db, listId);
  await courseExists(db, courseId);
  const [lessons, words] = await Promise.all([
    allLessons(db, courseId),
    db
      .prepare(
        `SELECT w.* FROM words w WHERE ${inList()} AND w.status != 'ignored' AND IFNULL(w.kanji, '') != ''
         AND NOT EXISTS (SELECT 1 FROM kanji_lesson_words lw JOIN kanji_lessons kl ON kl.id = lw.lesson_id WHERE lw.word_id = w.id AND kl.course_id = ?)
         ORDER BY w.source_order`,
      )
      .bind(listId, courseId)
      .all<WordRow>(),
  ]);
  const course: CourseKanji = new Map(lessons.flatMap((l) => [...l.kanji].map((k) => [k, { lessonId: l.id, position: l.position }] as const)));
  const byId = new Map(lessons.map(({ kanji: _k, position: _p, ...ref }) => [ref.id, ref]));
  const proposals: LessonProposal[] = [];
  const skipped: Word[] = [];
  for (const row of words.results) {
    const word = toWord(row);
    const lessonId = lessonFor(word.kanji, course);
    if (lessonId === null) skipped.push(word);
    else proposals.push({ word, lesson: byId.get(lessonId)! });
  }
  return { proposals, skipped };
}

/**
 * After an import into a lesson (Mikita: one Renshuu list per lesson): links
 * the imported words, new or already yours, to the lesson. Words written with
 * none of the lesson's kanji are left out and named, so stray entries don't
 * land in a lesson.
 */
export async function linkImported(db: D1Database, lessonId: number, words: readonly { kana: string; kanji: string | null }[], now: Date): Promise<{ linked: number; skipped: string[] }> {
  await lessonRow(db, lessonId);
  const kanji = await db.prepare('SELECT literal FROM kanji_lesson_kanji WHERE lesson_id = ?').bind(lessonId).all<{ literal: string }>();
  // The same rule as Add many words (src/screens/AddMany.tsx) uses on the client.
  const lesson = [{ id: lessonId, kanji: kanji.results.map((r) => r.literal).join('') }];
  const usesLesson = (written: string | null) => lessonsUsing(written, lesson).length > 0;
  const skipped = words.filter((w) => !usesLesson(w.kanji)).map((w) => w.kanji ?? w.kana);
  const wanted = words.filter((w) => usesLesson(w.kanji));
  const ids: number[] = [];
  for (let i = 0; i < wanted.length; i += 50) {
    const found = await db.batch<{ id: number }>(
      wanted.slice(i, i + 50).map((w) => db.prepare("SELECT id FROM words WHERE kana = ? AND IFNULL(kanji, '') = IFNULL(?, '')").bind(w.kana, w.kanji)),
    );
    for (const r of found) ids.push(...r.results.map((x) => x.id));
  }
  let linked = 0;
  for (let i = 0; i < ids.length; i += MAX_LINKS) linked += (await linkWords(db, ids.slice(i, i + MAX_LINKS).map((wordId) => ({ lessonId, wordId })), now)).linked;
  return { linked, skipped };
}
