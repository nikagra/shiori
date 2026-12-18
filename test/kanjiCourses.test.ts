import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { batches, kanjiToAttach, lessonFor, lessonName, lessonsUsing, lessonTitle, nextBatch, nextInCourse, type LessonSummary } from '../shared/kanjiCourse';
import { KANJI_LESSONS, SAKURA_N4_SEED } from '../shared/kanjiLessons';
import { backupToSql, parseBackup } from '../shared/backup';
import { parseRenshuuExport } from '../shared/renshuu';
import * as repo from '../worker/db';
import * as courses from '../worker/kanjiCourses';
import { createTestDb } from './d1';

const now = new Date('2026-12-09T10:00:00Z');
const root = join(import.meta.dirname, '..');

describe('batches of a lesson', () => {
  it('are threes, the last one two to four', () => {
    const sizes = (n: number) => batches([...Array(n).keys()]).map((b) => b.length);
    expect(sizes(10)).toEqual([3, 3, 4]);
    expect(sizes(8)).toEqual([3, 3, 2]);
    expect(sizes(9)).toEqual([3, 3, 3]);
    expect(sizes(7)).toEqual([3, 4]);
    expect(sizes(5)).toEqual([3, 2]);
    expect(sizes(4)).toEqual([4]);
    expect(sizes(1)).toEqual([1]);
    expect(sizes(0)).toEqual([]);
    expect(batches([...'住所京都府県市区町村'])).toEqual([['住', '所', '京'], ['都', '府', '県'], ['市', '区', '町', '村']]);
  });
});

describe('what to learn next', () => {
  const k = (flags: string) => [...flags].map((f) => ({ introduced: f === 'y' }));
  it('is the first batch with a kanji not introduced', () => {
    expect(nextBatch(k('yyyyyyyyyy'))).toBeNull();
    expect(nextBatch(k(''))).toBeNull();
    expect(nextBatch(k('nnnnnnn'))).toBe(1);
    expect(nextBatch(k('yyyyyynnnn'))).toBe(3);
    // A batch learned out of order is skipped; one with a kanji left is not.
    expect(nextBatch(k('nnnyyyyyyy'))).toBe(1);
    expect(nextBatch(k('yyyyynyyyy'))).toBe(2);
  });

  it('is in the first lesson, in course order, with a batch to learn', () => {
    const lesson = (id: number, kanji: string, next: number | null): LessonSummary => ({ id, label: String(id), title: '', group: null, kanji, words: 0, introduced: 0, nextBatch: next });
    expect(nextInCourse({ lessons: [lesson(1, '朝昼夜', null), lesson(2, '春夏秋冬東西南北', 2), lesson(3, '山川', 1)] })).toEqual({
      lesson: lesson(2, '春夏秋冬東西南北', 2),
      batch: 2,
      kanji: ['冬', '東', '西'],
    });
    expect(nextInCourse({ lessons: [lesson(1, '朝昼夜', null)] })).toBeNull();
  });
});

describe('a word’s lesson', () => {
  const course = new Map([
    ['形', { lessonId: 13, position: 13 }],
    ['図', { lessonId: 16, position: 16 }],
  ]);
  it('is the latest lesson among its kanji, or none', () => {
    expect(lessonFor('図形', course)).toBe(16);
    expect(lessonFor('形', course)).toBe(13);
    expect(lessonFor('猫', course)).toBeNull();
    expect(lessonFor(null, course)).toBeNull();
  });
  it('can be any lesson whose kanji it uses', () => {
    const lessons = [
      { id: 13, kanji: '活回主色形' },
      { id: 16, kanji: '場建物図号' },
      { id: 17, kanji: '交通' },
    ];
    expect(lessonsUsing('図形', lessons).map((l) => l.id)).toEqual([13, 16]);
    expect(lessonsUsing('ねこ', lessons)).toEqual([]);
  });
  it('is named as the book names it', () => {
    expect(lessonName('17')).toBe('L17');
    expect(lessonName('1-1')).toBe('1-1');
    expect(lessonTitle({ courseName: 'Sakura N4', label: '17', title: '交通 Traffic' })).toBe('Sakura N4 L17 交通 Traffic');
    expect(kanjiToAttach('駐車場 の 駐')).toEqual(['駐', '車', '場']);
  });
});

describe('kanji courses', () => {
  let db: D1Database;
  beforeEach(() => {
    db = createTestDb();
  });

  it('start with the class’s twenty N4 lessons, as the migration makes them', async () => {
    const migration = readFileSync(join(root, 'migrations', '0009_kanji_courses.sql'), 'utf8');
    expect(migration.trimEnd().endsWith(SAKURA_N4_SEED)).toBe(true);
    const [sakura] = await courses.listCourses(db);
    expect(sakura).toMatchObject({ name: 'Sakura N4', listId: null });
    expect(sakura.lessons.map((l) => [l.label, l.title, l.kanji])).toEqual(KANJI_LESSONS.map((l) => [String(l.lesson), l.theme, l.kanji]));
  });

  it('give the starting course the kanji test’s list, or the first kanji list', async () => {
    // As the migration runs on a database that already has them.
    const fresh = createTestDb();
    await fresh.exec('DELETE FROM kanji_lesson_kanji; DELETE FROM kanji_lessons; DELETE FROM kanji_courses;');
    const vocab = await repo.createList(fresh, 'Sakura Kanji Vocab', now);
    await fresh.exec(SAKURA_N4_SEED);
    expect((await courses.listCourses(fresh))[0].listId).toBe(vocab.id);
    await fresh.exec('DELETE FROM kanji_lesson_kanji; DELETE FROM kanji_lessons; DELETE FROM kanji_courses;');
    await repo.setKanjiTestSettings(fresh, { listId: 2 }, now);
    await fresh.exec(SAKURA_N4_SEED);
    expect((await courses.listCourses(fresh))[0].listId).toBe(2);
  });

  it('are made, renamed, given a list and deleted, leaving the words', async () => {
    const vocab = await repo.createList(db, 'N3 words', now);
    const n3 = await courses.createCourse(db, { name: '  N3   Somatome ', listId: vocab.id }, now);
    await expect(courses.createCourse(db, { name: 'N3 Somatome' }, now)).rejects.toThrow('already a course');
    await expect(courses.createCourse(db, { name: ' ' }, now)).rejects.toThrow("can't be empty");
    await expect(courses.createCourse(db, { name: 'X', listId: 99 }, now)).rejects.toThrow('list not found');
    await courses.updateCourse(db, n3.id, { name: 'Somatome N3', listId: null }, now);
    expect((await courses.listCourses(db)).map((c) => [c.name, c.listId])).toEqual([
      ['Sakura N4', null],
      ['Somatome N3', null],
    ]);
    await repo.importWords(db, parseRenshuuExport('駐車/ちゅうしゃ - parking').words, vocab.id, now);
    const lesson = await courses.createLesson(db, n3.id, { label: '1-1', title: '駐車場', group: 'Week 1' }, now);
    await courses.updateLesson(db, lesson.id, { kanji: '駐車' }, now);
    const [word] = await repo.listWords(db, vocab.id);
    await courses.linkWords(db, [{ lessonId: lesson.id, wordId: word.id }], now);
    await courses.deleteCourse(db, n3.id);
    expect((await courses.listCourses(db)).map((c) => c.name)).toEqual(['Sakura N4']);
    expect(await repo.listWords(db, vocab.id)).toHaveLength(1);
  });

  it('follow their list when it is merged or deleted', async () => {
    const a = await repo.createList(db, 'A', now);
    const b = await repo.createList(db, 'B', now);
    const course = await courses.createCourse(db, { name: 'C', listId: a.id }, now);
    await repo.mergeList(db, a.id, b.id, now);
    expect((await courses.listCourses(db)).find((c) => c.id === course.id)!.listId).toBe(b.id);
    await repo.deleteList(db, b.id);
    expect((await courses.listCourses(db)).find((c) => c.id === course.id)!.listId).toBeNull();
  });
});

describe('lessons', () => {
  let db: D1Database;
  let courseId: number;
  beforeEach(async () => {
    db = createTestDb();
    courseId = (await courses.createCourse(db, { name: 'N3' }, now)).id;
  });

  it('go at the end of their course, with a number unique in it', async () => {
    const one = await courses.createLesson(db, courseId, { label: '1-1', title: 'Parking', group: 'Week 1' }, now);
    await courses.createLesson(db, courseId, { label: '1-2', group: 'Week 1' }, now);
    await expect(courses.createLesson(db, courseId, { label: '1-1' }, now)).rejects.toThrow('already has a lesson with that number');
    await expect(courses.createLesson(db, courseId, { label: '' }, now)).rejects.toThrow("can't be empty");
    await expect(courses.createLesson(db, 999, { label: '1' }, now)).rejects.toThrow('course not found');
    const course = (await courses.listCourses(db)).find((c) => c.id === courseId)!;
    expect(course.lessons.map((l) => [l.label, l.title, l.group])).toEqual([
      ['1-1', 'Parking', 'Week 1'],
      ['1-2', '', 'Week 1'],
    ]);
    await courses.updateLesson(db, one.id, { title: '駐車場 Parking lot', group: '' }, now);
    expect((await courses.getLesson(db, one.id)).group).toBeNull();
  });

  it('hold kanji in order, each in one lesson of a course', async () => {
    const one = await courses.createLesson(db, courseId, { label: '1' }, now);
    const two = await courses.createLesson(db, courseId, { label: '2' }, now);
    await courses.updateLesson(db, one.id, { kanji: '駐 無 満 駐' }, now);
    expect((await courses.getLesson(db, one.id)).kanji).toBe('駐無満');
    await expect(courses.updateLesson(db, two.id, { kanji: '向満' }, now)).rejects.toThrow('満 is already in lesson 1 of N3');
    await expect(courses.updateLesson(db, two.id, { kanji: 'かな' }, now)).rejects.toThrow('kanji only');
    await courses.updateLesson(db, one.id, { kanji: '満駐' }, now);
    await courses.updateLesson(db, two.id, { kanji: '無向' }, now);
    expect((await courses.getLesson(db, two.id)).kanji).toBe('無向');
    // Another course can have the same kanji.
    const sakura = (await courses.listCourses(db))[0];
    expect(sakura.lessons[0].kanji).toContain('所');
    expect((await courses.lessonsOfKanji(db, '無')).map((l) => [l.courseName, l.label])).toEqual([['N3', '2']]);
    await courses.deleteLesson(db, two.id);
    expect(await courses.lessonsOfKanji(db, '無')).toEqual([]);

    // A change from another device since you looked isn't overwritten.
    await expect(courses.updateLesson(db, one.id, { kanji: '満駐無', was: '駐無満' }, now)).rejects.toThrow('changed since you opened it');
    await courses.updateLesson(db, one.id, { kanji: '満駐無', was: '満駐' }, now);
    expect((await courses.getLesson(db, one.id)).kanji).toBe('満駐無');

    // Its next batch follows the kanji introduced.
    const lessonOne = async () => (await courses.listCourses(db)).find((c) => c.id === courseId)!.lessons.find((l) => l.id === one.id)!;
    expect((await lessonOne()).nextBatch).toBe(1);
    await repo.setKanjiIntroduced(db, ['満', '駐', '無'], true, now);
    expect(await lessonOne()).toMatchObject({ introduced: 3, nextBatch: null });
    expect((await courses.getLesson(db, one.id)).nextBatch).toBeNull();
  });

  it('refuse request bodies that are not fields of text', async () => {
    await expect(courses.createCourse(db, null, now)).rejects.toThrow('as an object');
    await expect(courses.createCourse(db, { name: {} }, now)).rejects.toThrow('a course name must be text');
    await expect(courses.createLesson(db, courseId, [], now)).rejects.toThrow('as an object');
    await expect(courses.updateLesson(db, 1, null, now)).rejects.toThrow('as an object');
    await expect(courses.updateCourse(db, courseId, { name: 3 }, now)).rejects.toThrow('must be text');
    // Course names, like list names, don't differ by case alone.
    await expect(courses.createCourse(db, { name: 'n3' }, now)).rejects.toThrow('already a course');
  });

  it('link words: one by one, a whole list from a proposal, or an import; never moving them', async () => {
    const list = await repo.createList(db, 'N3 words', now);
    const other = await repo.createList(db, 'Manga words', now);
    const one = await courses.createLesson(db, courseId, { label: '1' }, now);
    const two = await courses.createLesson(db, courseId, { label: '2' }, now);
    await courses.updateLesson(db, one.id, { kanji: '駐車' }, now);
    await courses.updateLesson(db, two.id, { kanji: '無料' }, now);
    await repo.importWords(db, parseRenshuuExport('駐車/ちゅうしゃ - parking\n無料駐車/むりょうちゅうしゃ - free parking\n猫/ねこ - cat\nねこ - cat').words, list.id, now);
    await repo.importWords(db, parseRenshuuExport('車/くるま - car').words, other.id, now);
    const words = await repo.listWords(db, list.id);
    const id = (kana: string) => words.find((w) => w.kana === kana)!.id;

    // The proposal: the latest lesson among a word's kanji; words with none of the course's kanji are left out.
    const { proposals, skipped } = await courses.lessonProposals(db, list.id, courseId);
    expect(proposals.map((p) => [p.word.kanji, p.lesson.label])).toEqual([
      ['駐車', '1'],
      ['無料駐車', '2'],
    ]);
    expect(skipped.map((w) => w.kanji)).toEqual(['猫']);
    expect((await courses.linkWords(db, proposals.map((p) => ({ lessonId: p.lesson.id, wordId: p.word.id })), now)).linked).toBe(2);
    // Linked words aren't proposed again.
    expect((await courses.lessonProposals(db, list.id, courseId)).proposals).toEqual([]);
    // A word from another list put in this one too is proposed like the rest.
    await repo.setWordList(db, (await repo.listWords(db, other.id))[0].id, list.id, true, now);
    expect((await courses.lessonProposals(db, list.id, courseId)).proposals.map((p) => p.word.kanji)).toEqual(['車']);

    // A word's own lessons: the ones it could be in, and the one it's in.
    const free = await courses.wordLessons(db, id('むりょうちゅうしゃ'));
    // 料 is in the Sakura course's lesson 14 too: lessons of every course are offered.
    expect(free.options.map((l) => [l.courseName, l.label])).toEqual([
      ['Sakura N4', '14'],
      ['N3', '1'],
      ['N3', '2'],
    ]);
    expect(free.linked.map((l) => l.label)).toEqual(['2']);
    const sakura = free.options.find((l) => l.courseName === 'Sakura N4')!;
    const setLesson = (kana: string, lessonId: number, linked: boolean) => courses.setWordLesson(db, id(kana), { lessonId, linked }, now);
    // A word stays in every lesson it's linked to, in any course.
    expect((await setLesson('むりょうちゅうしゃ', one.id, true)).linked.map((l) => [l.courseName, l.label])).toEqual([
      ['N3', '1'],
      ['N3', '2'],
    ]);
    expect((await setLesson('むりょうちゅうしゃ', sakura.id, true)).linked.map((l) => [l.courseName, l.label])).toEqual([
      ['Sakura N4', '14'],
      ['N3', '1'],
      ['N3', '2'],
    ]);
    expect((await setLesson('むりょうちゅうしゃ', sakura.id, false)).linked.map((l) => l.label)).toEqual(['1', '2']);
    await expect(setLesson('ねこ', one.id, true)).rejects.toThrow("whose kanji it's written with");
    await expect(courses.setWordLesson(db, id('ねこ'), null, now)).rejects.toThrow('as an object');
    await expect(courses.setWordLesson(db, id('ねこ'), { lessonId: one.id, linked: 'yes' }, now)).rejects.toThrow('true or false');
    await setLesson('むりょうちゅうしゃ', one.id, false);
    expect((await courses.wordLessons(db, id('むりょうちゅうしゃ'))).linked.map((l) => l.label)).toEqual(['2']);
    // Linking to another lesson, from a proposal or an import, keeps the link it has.
    await courses.linkWords(db, [{ lessonId: one.id, wordId: id('むりょうちゅうしゃ') }], now);
    expect((await courses.wordLessons(db, id('むりょうちゅうしゃ'))).linked.map((l) => l.label)).toEqual(['1', '2']);
    // Undo after linking takes out only those links.
    expect(await courses.unlinkWords(db, [{ lessonId: one.id, wordId: id('むりょうちゅうしゃ') }])).toEqual({ unlinked: 1 });
    expect((await courses.wordLessons(db, id('むりょうちゅうしゃ'))).linked.map((l) => l.label)).toEqual(['2']);
    await expect(courses.unlinkWords(db, [{ lessonId: 1 }])).rejects.toThrow('lessonId and a wordId');

    // An import into a lesson links its words, new or yours already (in any list), but not those without the lesson's
    // kanji: 無料 is the course's other lesson, so it isn't moved here.
    const imported = parseRenshuuExport('車/くるま - car\n猫/ねこ - cat\n駐車場/ちゅうしゃじょう - parking lot\n無料/むりょう - free').words;
    await repo.importWords(db, imported, list.id, now);
    const result = await courses.linkImported(db, one.id, imported, now);
    expect(result).toEqual({ linked: 2, skipped: ['猫', '無料'] });
    const lesson = await courses.getLesson(db, one.id);
    expect(lesson.wordList.map((w) => [w.kanji, w.listName])).toEqual([
      ['駐車', 'N3 words'],
      ['車', 'Manga words'],
      ['駐車場', 'N3 words'],
    ]);
    expect(lesson.words).toBe(3);

    // Unlinking, and deleting a word, drop the link only.
    await courses.unlinkWord(db, one.id, id('ちゅうしゃ'));
    await repo.deleteWord(db, id('むりょうちゅうしゃ'));
    expect((await courses.getLesson(db, two.id)).wordList).toEqual([]);
    expect((await courses.getLesson(db, one.id)).wordList.map((w) => w.kanji)).toEqual(['車', '駐車場']);
    await expect(courses.linkWords(db, [{ lessonId: 'x', wordId: 1 }], now)).rejects.toThrow('lessonId and a wordId');
  });
});

describe('backups and kanji courses', () => {
  it('keep the starting course when loading a backup from before courses', async () => {
    const db = createTestDb();
    const vocab = await repo.createList(db, 'Sakura Kanji Vocab', now);
    const backup = await repo.exportAll(db, now);
    const old = structuredClone(backup);
    old.schema = '0008_kanji_test';
    for (const t of ['kanji_courses', 'kanji_lessons', 'kanji_lesson_kanji', 'kanji_lesson_words'] as const) delete (old.tables as Partial<typeof old.tables>)[t];
    for (const replace of [false, true]) {
      const restored = createTestDb();
      await restored.exec(backupToSql(parseBackup(JSON.stringify(old)), { replace }));
      const [sakura] = await courses.listCourses(restored);
      expect(sakura.lessons).toHaveLength(20);
      expect(sakura.listId).toBeNull();
      expect((await repo.kanjiTestSettings(restored)).listId).toBe(vocab.id);
    }
  });
});
