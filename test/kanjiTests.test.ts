import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { lessonsLabel } from '../shared/kanjiCourse';
import { compareTests, nearestTest, readiness, readinessText, testScope, toTestWord, type KanjiTestLesson, type TestWord } from '../shared/kanjiTest';
import * as courses from '../worker/kanjiCourses';
import * as tests from '../worker/kanjiTests';
import { createTestDb } from './d1';

const now = new Date('2026-12-13T10:00:00Z');
const root = join(import.meta.dirname, '..');

describe('kanji tests', () => {
  let db: D1Database;
  let courseId: number;
  let lessonIds: number[];
  beforeEach(async () => {
    db = createTestDb();
    const [sakura] = await courses.listCourses(db);
    courseId = sakura.id;
    lessonIds = sakura.lessons.map((l) => l.id);
  });

  it('cover lessons of their course, listed in its order, dated ones first', async () => {
    const summary = await tests.createTest(db, { courseId, name: ' Summary L1–L10 ', date: '2027-01-20', lessons: lessonIds.slice(0, 10).reverse() }, now);
    expect(summary).toMatchObject({ courseId, name: 'Summary L1–L10', date: '2027-01-20', lessons: lessonIds.slice(0, 10) });
    const undated = await tests.createTest(db, { courseId, name: 'L5 quiz', lessons: [lessonIds[4]] }, now);
    const soon = await tests.createTest(db, { courseId, name: 'L3–L4', date: '2026-12-16', lessons: [lessonIds[3], lessonIds[2], lessonIds[3]] }, now);
    expect(soon.lessons).toEqual([lessonIds[2], lessonIds[3]]);
    expect((await tests.listTests(db)).map((t) => t.id)).toEqual([soon.id, summary.id, undated.id]);
    expect((await tests.listTests(db, courseId + 1)).length).toBe(0);
  });

  it('refuse a name, date or lessons that don’t fit', async () => {
    const ok = { courseId, name: 'Test', date: '2026-12-16', lessons: [lessonIds[0]] };
    await expect(tests.createTest(db, { ...ok, courseId: 999 }, now)).rejects.toThrow('course not found');
    await expect(tests.createTest(db, { ...ok, courseId: 'x' }, now)).rejects.toMatchObject({ status: 400 });
    await expect(tests.createTest(db, { ...ok, date: '2026-02-30' }, now)).rejects.toThrow('date must be like 2026-12-16');
    await expect(tests.createTest(db, { ...ok, name: '  ' }, now)).rejects.toThrow(/name/);
    await expect(tests.createTest(db, { ...ok, date: '16.12.2026' }, now)).rejects.toThrow('date must be like 2026-12-16');
    await expect(tests.createTest(db, { ...ok, lessons: [] }, now)).rejects.toThrow('lessons must list one or more lesson ids');
    await expect(tests.createTest(db, { ...ok, lessons: [123456] }, now)).rejects.toThrow("lessons must be the course's lessons");
    await expect(tests.updateTest(db, 999, { name: 'x' }, now)).rejects.toThrow('test not found');
  });

  it('change only what you send, and can be deleted', async () => {
    const t = await tests.createTest(db, { courseId, name: 'L1 test', date: '2026-12-16', lessons: [lessonIds[0]] }, now);
    expect(await tests.updateTest(db, t.id, { date: null }, now)).toMatchObject({ name: 'L1 test', date: null, lessons: [lessonIds[0]] });
    expect(await tests.updateTest(db, t.id, { lessons: [lessonIds[1], lessonIds[0]], name: 'L1–L2 test' }, now)).toMatchObject({ name: 'L1–L2 test', lessons: lessonIds.slice(0, 2) });
    await expect(tests.updateTest(db, t.id, {}, now)).rejects.toThrow('send name, date or lessons');
    await tests.deleteTest(db, t.id);
    expect(await tests.listTests(db)).toEqual([]);
  });

  it('leave out a deleted lesson, and go with their course', async () => {
    const t = await tests.createTest(db, { courseId, name: 'L1–L2', lessons: lessonIds.slice(0, 2) }, now);
    await courses.deleteLesson(db, lessonIds[1]);
    expect((await tests.listTests(db))[0]).toMatchObject({ id: t.id, lessons: [lessonIds[0]] });
    // The last lesson's id comes back for a new lesson: it doesn't join the old test, and a test left with no lesson goes.
    const last = lessonIds.at(-1)!;
    await tests.createTest(db, { courseId, name: 'L20', lessons: [last] }, now);
    await tests.updateTest(db, t.id, { lessons: [lessonIds[0], last] }, now);
    await courses.deleteLesson(db, last);
    const added = await courses.createLesson(db, courseId, { label: '21', title: 'New' }, now);
    expect(added.id).toBe(last);
    expect((await tests.listTests(db)).map((x) => [x.name, x.lessons])).toEqual([['L1–L2', [lessonIds[0]]]]);
    await courses.deleteCourse(db, courseId);
    expect(await tests.listTests(db)).toEqual([]);
  });
});

describe('the kanji tests migration', () => {
  /** Runs the migrations up to (and with) `last`, after `after`. */
  const upTo = (sqlite: DatabaseSync, last: string, after = '') => {
    for (const f of readdirSync(join(root, 'migrations')).filter((f) => f.endsWith('.sql')).sort()) {
      if (f > after && f <= last) sqlite.exec(readFileSync(join(root, 'migrations', f), 'utf8'));
    }
  };

  it('turns the test date kept so far into a test of the whole course', () => {
    const sqlite = new DatabaseSync(':memory:');
    upTo(sqlite, '0012_kanji_cards.sql');
    sqlite.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('kanji_test', ?, 'x')").run(JSON.stringify({ listId: null, date: '2026-12-16' }));
    upTo(sqlite, '0013_kanji_tests.sql', '0012_kanji_cards.sql');
    const rows = sqlite.prepare('SELECT course_id, name, date, lessons FROM kanji_tests').all();
    const lessons = sqlite.prepare('SELECT id FROM kanji_lessons ORDER BY position').all().map((r) => r.id);
    expect(rows).toEqual([{ course_id: 1, name: 'Sakura N4 test', date: '2026-12-16', lessons: JSON.stringify(lessons) }]);
    expect(lessons.length).toBe(20);
  });

  it('falls back to the first course when the one set is gone, and keeps one that exists', () => {
    for (const [courseId, expected] of [[999, 1], [2, 2]] as const) {
      const sqlite = new DatabaseSync(':memory:');
      upTo(sqlite, '0012_kanji_cards.sql');
      sqlite.exec("INSERT INTO kanji_courses (name, position, created_at, updated_at) VALUES ('N3', 2, 'x', 'x')");
      sqlite.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('kanji_test', ?, 'x')").run(JSON.stringify({ courseId, listId: null, date: '2026-12-16' }));
      upTo(sqlite, '0013_kanji_tests.sql', '0012_kanji_cards.sql');
      expect(sqlite.prepare('SELECT course_id FROM kanji_tests').all().map((r) => r.course_id)).toEqual([expected]);
    }
  });

  it('makes no test without a date', () => {
    const sqlite = new DatabaseSync(':memory:');
    upTo(sqlite, '0012_kanji_cards.sql');
    sqlite.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('kanji_test', ?, 'x')").run(JSON.stringify({ listId: 3, date: null }));
    upTo(sqlite, '0013_kanji_tests.sql', '0012_kanji_cards.sql');
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM kanji_tests').get()!.n).toBe(0);
  });
});

describe('a test’s scope and countdown', () => {
  it('is a lesson test up to two lessons, else a summary', () => {
    expect(testScope(1)).toBe('Lesson test');
    expect(testScope(2)).toBe('Lesson test');
    expect(testScope(3)).toBe('Summary test');
  });
  it('names lessons as ranges', () => {
    const course = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ lesson: n * 10, label: String(n) }));
    expect(lessonsLabel([20], course)).toBe('L2');
    expect(lessonsLabel([10, 20, 30, 40, 50, 60, 70], course)).toBe('L1–L7');
    expect(lessonsLabel([10, 30, 50, 60, 70], course)).toBe('L1, L3, L5–L7');
  });
  it('are listed dated first, by date, as the server lists them', () => {
    const list = [{ id: 3, date: null }, { id: 2, date: '2027-01-20' }, { id: 1, date: '2026-12-16' }, { id: 4, date: '2026-12-16' }];
    expect([...list].sort(compareTests).map((t) => t.id)).toEqual([1, 4, 2, 3]);
  });
  it('counts down to the nearest test to come', () => {
    const list = [
      { id: 1, date: '2026-12-10' },
      { id: 2, date: null },
      { id: 3, date: '2027-01-20' },
      { id: 4, date: '2026-12-16' },
    ];
    expect(nearestTest(list, new Date(2026, 11, 13))?.id).toBe(4);
    expect(nearestTest(list, new Date(2026, 11, 16))?.id).toBe(4);
    expect(nearestTest(list, new Date(2026, 11, 17))?.id).toBe(3);
    expect(nearestTest(list, new Date(2027, 0, 21))).toBeNull();
  });
});

describe('readiness', () => {
  const kanji = (literal: string, lesson: number, introduced: boolean, later = false) => ({ literal, lesson, meanings: ['x'], readings: [], similar: [], later, introduced });
  const l2: KanjiTestLesson = { lesson: 2, label: '2', theme: '', kanji: [kanji('明', 2, true), kanji('暗', 2, false), kanji('夜', 2, true, true)] };
  const l3: KanjiTestLesson = { lesson: 3, label: '3', theme: '', kanji: [kanji('会', 3, false), kanji('社', 3, true)] };
  const word = (id: number, written: string, learned: boolean, lessons: number[] = []): TestWord => ({ id, kanji: written, kana: 'あ', coreMeaning: 'x', furigana: null, lessons, learned });

  it('of a lesson counts its Now kanji, the words asking about them, and questions answered right', () => {
    const words = [word(1, '明るい', true), word(2, '暗い', false, [2]), word(3, '夜', true), word(4, '猫', true)];
    const none = readiness([l2], words, {});
    expect(none).toMatchObject({ kanji: 2, introduced: 1, words: 2, learned: 1, right: 0 });
    expect(none.questions).toBeGreaterThan(2);
    const ready = readiness([l2], words, { 'reading:1': { rights: 2, misses: 1 }, 'meaning:暗': { rights: 1, misses: 1 } });
    expect(ready.right).toBe(1);
    expect(readinessText(ready)).toBe(`1 of 2 kanji introduced · 1 of 2 words learned · 1 of ${ready.questions} questions right`);
    expect(readinessText({ kanji: 3, introduced: 3, words: 1, learned: 0, questions: 1, right: 1 })).toBe('3 of 3 kanji introduced · 0 of 1 word learned · 1 of 1 question right');
  });

  it('of a test counts a word using two of its lessons’ kanji once, as practice asks it', () => {
    const words = [word(1, '明るい', false), word(2, '会社', true), word(3, '明社', false, [2, 3])];
    const both = readiness([l2, l3], words, {});
    expect(both).toMatchObject({ kanji: 4, introduced: 2, words: 3, learned: 1 });
    expect(both.questions).toBeLessThan(readiness([l2], words, {}).questions + readiness([l3], words, {}).questions);
  });

  it('counts a word learned only while it’s in review, not a leech', () => {
    const w = { id: 1, kanji: '明', kana: 'あ', coreMeaning: 'x', furigana: null };
    expect(toTestWord({ ...w, status: 'graduated', leechAt: null }).learned).toBe(true);
    expect(toTestWord({ ...w, status: 'graduated', leechAt: '2026-12-01' }).learned).toBe(false);
    expect(toTestWord({ ...w, status: 'on_page' }).learned).toBe(false);
  });
});
