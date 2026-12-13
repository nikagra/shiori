import { MAX_TEST_NAME, type KanjiTestPlan } from '../shared/kanjiTest';
import { AppError, cleanText, iso } from './db';

// Kanji tests with a scope (phase 3b; migration 0013_kanji_tests): a name, a
// date and the lessons of one course a test covers. Test practice prepares
// for one, and Home counts down to the nearest.

interface TestRow {
  id: number;
  course_id: number;
  name: string;
  date: string | null;
  lessons: string;
  /** The course's lesson ids in order, as one string. */
  course_lessons: string | null;
}

const TEST_SQL = `SELECT t.id, t.course_id, t.name, t.date, t.lessons,
    (SELECT group_concat(id) FROM (SELECT id FROM kanji_lessons WHERE course_id = t.course_id ORDER BY position)) AS course_lessons
  FROM kanji_tests t`;

/** A test as stored, its lessons in the course's order, a deleted lesson left out. */
function toPlan(r: TestRow): KanjiTestPlan {
  const picked = new Set(JSON.parse(r.lessons) as number[]);
  const order = r.course_lessons ? r.course_lessons.split(',').map(Number) : [];
  return { id: r.id, courseId: r.course_id, name: r.name, date: r.date, lessons: order.filter((id) => picked.has(id)) };
}

/** Every test (or a course's), the dated ones first by date. */
export async function listTests(db: D1Database, courseId?: number): Promise<KanjiTestPlan[]> {
  const rows =
    courseId === undefined
      ? await db.prepare(`${TEST_SQL} ORDER BY t.date IS NULL, t.date, t.id`).all<TestRow>()
      : await db.prepare(`${TEST_SQL} WHERE t.course_id = ? ORDER BY t.date IS NULL, t.date, t.id`).bind(courseId).all<TestRow>();
  return rows.results.map(toPlan);
}

async function getTest(db: D1Database, id: number): Promise<KanjiTestPlan> {
  const row = await db.prepare(`${TEST_SQL} WHERE t.id = ?`).bind(id).first<TestRow>();
  if (!row) throw new AppError(404, 'test not found');
  return toPlan(row);
}

function dateField(value: unknown): string | null {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) throw new AppError(400, 'date must be like 2026-12-16');
  return value;
}

/** A test's lessons: one or more lessons of its course. */
async function lessonsField(db: D1Database, courseId: number, value: unknown): Promise<number[]> {
  if (!Array.isArray(value) || value.length === 0 || !value.every((id) => Number.isInteger(id))) throw new AppError(400, 'lessons must list one or more lesson ids');
  const ids = [...new Set(value as number[])];
  const rows = await db.prepare('SELECT id FROM kanji_lessons WHERE course_id = ?').bind(courseId).all<{ id: number }>();
  const course = new Set(rows.results.map((r) => r.id));
  if (ids.some((id) => !course.has(id))) throw new AppError(400, "lessons must be the course's lessons");
  return ids;
}

function fields(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError(400, 'send the fields as an object');
  return input as Record<string, unknown>;
}

/** Body { courseId, name, date, lessons }. */
export async function createTest(db: D1Database, input: unknown, now: Date): Promise<KanjiTestPlan> {
  const body = fields(input);
  const courseId = body.courseId;
  if (!Number.isInteger(courseId) || !(await db.prepare('SELECT 1 FROM kanji_courses WHERE id = ?').bind(courseId).first())) throw new AppError(404, 'course not found');
  const name = cleanText(body.name, 'name', MAX_TEST_NAME, true);
  const date = dateField(body.date ?? null);
  const lessons = await lessonsField(db, courseId as number, body.lessons);
  const row = await db
    .prepare('INSERT INTO kanji_tests (course_id, name, date, lessons, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id')
    .bind(courseId, name, date, JSON.stringify(lessons), iso(now), iso(now))
    .first<{ id: number }>();
  return getTest(db, row!.id);
}

/** Changes a test's name, date or lessons (the ones you send). */
export async function updateTest(db: D1Database, id: number, input: unknown, now: Date): Promise<KanjiTestPlan> {
  const body = fields(input);
  const test = await getTest(db, id);
  const sets: string[] = [];
  const values: unknown[] = [];
  if (body.name !== undefined) sets.push('name = ?') && values.push(cleanText(body.name, 'name', MAX_TEST_NAME, true));
  if (body.date !== undefined) sets.push('date = ?') && values.push(dateField(body.date));
  if (body.lessons !== undefined) sets.push('lessons = ?') && values.push(JSON.stringify(await lessonsField(db, test.courseId, body.lessons)));
  if (!sets.length) throw new AppError(400, 'send name, date or lessons');
  await db.prepare(`UPDATE kanji_tests SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).bind(...values, iso(now), id).run();
  return getTest(db, id);
}

export async function deleteTest(db: D1Database, id: number): Promise<void> {
  await getTest(db, id);
  await db.prepare('DELETE FROM kanji_tests WHERE id = ?').bind(id).run();
}
