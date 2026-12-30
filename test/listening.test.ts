import { beforeEach, describe, expect, it } from 'vitest';
import { checkListeningTest, clock, listeningStats, trapOf, haveWord, revealEnd, listeningStreak, parseListeningFile, studyDayKey, videoIdOf, type ListeningTestInput } from '../shared/listening';
import { draftQuestions, readCaptions } from '../shared/listeningDraft';
import * as listening from '../worker/listening';
import { createTestDb } from './d1';

const now = new Date('2026-12-23T10:00:00Z');
const dayStart = new Date('2026-12-23T03:00:00Z');

/** A small test: two questions of part 1 (one without its answer) and one of part 4. */
const sample = (over: Partial<ListeningTestInput> = {}): ListeningTestInput => ({
  level: 'N5',
  title: 'N5 practice 1',
  videoId: 'TaXw3mCphMo',
  questions: [
    { part: 4, number: 1, start: 1354, end: 1375, options: 3, answer: 2, transcript: '山田さんは毎日学校まで何で来ますか。' },
    { part: 1, number: 1, start: 107, end: 150, options: 4, answer: 3, transcript: 'スパゲティを2つとりんごジュースを1つお願いします。' },
    { part: 1, number: 2, start: 161, end: 210, options: 4, answer: null, transcript: 'じゃあ緑をください。' },
  ],
  ...over,
});

describe('listening files', () => {
  it('reads a video id from an address or the id itself', () => {
    expect(videoIdOf('TaXw3mCphMo')).toBe('TaXw3mCphMo');
    expect(videoIdOf('https://www.youtube.com/watch?v=TaXw3mCphMo&list=PL1')).toBe('TaXw3mCphMo');
    expect(videoIdOf('https://youtu.be/TaXw3mCphMo?si=x')).toBe('TaXw3mCphMo');
    expect(videoIdOf('https://example.com/')).toBeNull();
  });

  it('checks a test and puts its questions in order', () => {
    const { test, problems } = checkListeningTest(sample());
    expect(problems).toEqual([]);
    expect(test!.questions.map((q) => `${q.part}-${q.number}`)).toEqual(['1-1', '1-2', '4-1']);
  });

  it('says what is wrong in a hand-made file', () => {
    const bad = { ...sample(), level: 'N9', questions: [{ part: 5, number: 1, start: 10, end: 5, options: 4, answer: 6, transcript: '' }] };
    const { test, problems } = checkListeningTest(bad);
    expect(test).toBeNull();
    expect(problems).toEqual([
      'test: level must be one of N5, N4, N3, N2, N1',
      'test, question 1: part must be 1–4',
      'test, question 1: end must come after start',
      'test, question 1: answer must be one of the options, or null',
    ]);
  });

  it('takes one test, a list, or { tests }', () => {
    expect(parseListeningFile(JSON.stringify(sample())).tests).toHaveLength(1);
    expect(parseListeningFile(JSON.stringify([sample(), sample({ videoId: 'ylaULLo6r0w' })])).tests).toHaveLength(2);
    expect(parseListeningFile(JSON.stringify({ tests: [sample()] })).tests).toHaveLength(1);
    expect(parseListeningFile('not json').problems).toEqual(['the file is not JSON']);
    expect(parseListeningFile('{"tests": []}').problems).toEqual(['the file has no tests']);
    expect(parseListeningFile(JSON.stringify({ ...sample(), questions: [{ ...sample().questions[0], transcript: 3 }] })).problems).toEqual(['test, question 1: transcript must be text']);
  });

  it('finds the trap a wrong answer fell into', () => {
    const notes = { key: { text: 'k', why: 'w' }, traps: [{ kind: 'changed' as const, text: 'a', option: 1 }, { kind: 'otherPerson' as const, text: 'b', option: 3 }] };
    expect(trapOf({ part: 4, answer: 2, picked: 3, notes })).toBe('otherPerson');
    expect(trapOf({ part: 4, answer: 2, picked: 2, notes })).toBeNull();
    // Notes drafted for another answer than the one put right don't count.
    expect(trapOf({ part: 4, answer: 1, picked: 3, notes })).toBeNull();
    expect(trapOf({ part: 4, answer: 2, picked: 3, notes: null })).toBeNull();
    // Parts 1-2: the question's first trap.
    const pictures = { ...notes, traps: [{ kind: 'rejected' as const, text: 'a' }, { kind: 'changed' as const, text: 'b' }] };
    expect(trapOf({ part: 1, answer: 2, picked: 4, notes: pictures })).toBe('rejected');
  });

  it('adds up your answers by part and by trap, most often first', () => {
    const notes = (kind: 'changed' | 'rejected') => ({ key: { text: 'k', why: 'w' }, traps: [{ kind, text: 'a' }] });
    const stats = listeningStats(
      [
        { part: 1, answer: 1, picked: 1, notes: notes('changed') },
        { part: 1, answer: 1, picked: 2, notes: notes('rejected') },
        { part: 2, answer: 1, picked: 2, notes: notes('changed') },
        { part: 2, answer: 1, picked: 3, notes: notes('changed') },
      ],
      { changed: 4 },
    );
    expect(stats).toEqual({
      answered: 4,
      parts: [
        { part: 1, answered: 2, right: 1 },
        { part: 2, answered: 2, right: 0 },
      ],
      traps: [
        { kind: 'changed', count: 2, left: 4 },
        { kind: 'rejected', count: 1, left: 0 },
      ],
    });
  });

  it('checks a question’s words', () => {
    const words = (w: unknown) => checkListeningTest({ ...sample(), questions: [{ ...sample().questions[0], words: w }] });
    expect(words([{ word: ' 持ってくる ', reading: 'もってくる' }]).test!.questions[0].words).toEqual([{ word: '持ってくる', reading: 'もってくる' }]);
    expect(words(undefined).test!.questions[0].words).toEqual([]);
    const at = 'test, question 1: words';
    expect(words('持つ').problems).toEqual([`${at} must be a list of at most 20`]);
    expect(words([{ word: '', reading: 'もつ' }]).problems).toEqual([`${at}: word 1 must be 1–30 characters`]);
    expect(words([{ word: '持つ', reading: 'motsu' }]).problems).toEqual([`${at}: word 1 reading must be kana, at most 30`]);
    expect(words([{ word: '持つ', reading: 'ー' }]).problems).toEqual([`${at}: word 1 reading must be kana, at most 30`]);
    expect(words([{ word: 'デパート', reading: 'デパート' }]).problems).toEqual([]);
    expect(words(Array.from({ length: 21 }, (_, i) => ({ word: `語${i}`, reading: 'ご' }))).problems).toEqual([`${at} must be a list of at most 20`]);
    expect(words([{ word: '持つ', reading: 'もつ' }, { word: '持つ', reading: 'もつ' }]).problems).toEqual([`${at}: 持つ is there twice`]);
  });

  it('knows a word you have: the same reading and spelling, as Shiori tells words apart', () => {
    const w = { word: '箸', reading: 'はし' };
    expect(haveWord(w, { kana: 'はし', kanji: '箸' })).toBe(true);
    // Kana only, it could be 橋 as well: the entry, opened, says whether it's yours.
    expect(haveWord(w, { kana: 'はし', kanji: null })).toBe(false);
    expect(haveWord(w, { kana: 'はし', kanji: '橋' })).toBe(false);
    expect(haveWord({ word: 'はし', reading: 'はし' }, { kana: 'はし', kanji: null })).toBe(true);
    expect(haveWord({ word: 'ゴミ', reading: 'ごみ' }, { kana: 'ごみ', kanji: 'ゴミ' })).toBe(true);
  });

  it('writes video times as m:ss', () => {
    expect(clock(107.4)).toBe('1:47');
    expect(clock(1548)).toBe('25:48');
  });
});

describe('the listening streak', () => {
  // Local times: the tests run in whatever zone the machine has, so build them locally.
  const at = (day: number, hour = 20) => new Date(2026, 11, day, hour).toISOString();
  const three = (day: number) => [at(day), at(day), at(day)];

  it('counts days in a row with the day’s questions done', () => {
    const answers = [...three(20), ...three(21), ...three(22)];
    expect(listeningStreak(answers, new Date(2026, 11, 22, 21))).toBe(3);
  });

  it('keeps yesterday’s streak until today is done, and loses it after a missed day', () => {
    const answers = [...three(20), ...three(21)];
    expect(listeningStreak(answers, new Date(2026, 11, 22, 9))).toBe(2);
    expect(listeningStreak([...answers, at(22)], new Date(2026, 11, 22, 21))).toBe(2);
    expect(listeningStreak(answers, new Date(2026, 11, 23, 9))).toBe(0);
  });

  it('counts an answer after midnight to the day before, as review does', () => {
    expect(studyDayKey(new Date(2026, 11, 23, 2))).toBe('2026-12-22');
    expect(listeningStreak([at(22, 22), at(22, 23), at(23, 1)], new Date(2026, 11, 23, 2))).toBe(1);
  });
});

describe('listening in the database', () => {
  let db: D1Database;
  beforeEach(() => {
    db = createTestDb();
  });

  it('counts what catches you, and gives a round of questions with a trap', async () => {
    const trap = (kind: string) => ({ key: { text: 'k', why: 'w' }, traps: [{ kind, text: 'a' }] });
    const t = sample();
    t.questions[1] = { ...t.questions[1], notes: trap('changed') as never };
    t.questions[2] = { ...t.questions[2], answer: 1, notes: trap('changed') as never };
    t.questions[0] = { ...t.questions[0], notes: { key: { text: 'k', why: 'w' }, traps: [{ kind: 'rejected', text: 'a', option: 3 }] } as never };
    await listening.saveTests(db, { tests: [t] }, now);
    const day = await listening.today(db, dayStart, now, 3);
    const [q1, q2, q4] = day.questions;
    await listening.answer(db, q1.id, 4, now); // part 1-1 wrong: changed
    await listening.answer(db, q4.id, 3, now); // part 4 wrong: rejected
    expect(await listening.stats(db)).toEqual({
      answered: 2,
      parts: [
        { part: 1, answered: 1, right: 0 },
        { part: 4, answered: 1, right: 0 },
      ],
      // A tie goes in the order of TRAP_KINDS.
      traps: [
        { kind: 'rejected', count: 1, left: 0 },
        { kind: 'changed', count: 1, left: 1 },
      ],
    });
    // The round: questions not yet answered with that trap, whatever the day's level.
    const n4 = sample({ level: 'N4', videoId: 'ylaULLo6r0w' });
    n4.questions = [
      { ...n4.questions[1], answer: 2, notes: trap('changed') as never },
      // In parts 1-2 only the first trap counts: this one is "rejected".
      { ...n4.questions[2], answer: 2, notes: { key: { text: 'k', why: 'w' }, traps: [{ kind: 'rejected', text: 'a' }, { kind: 'changed', text: 'b' }] } as never },
    ];
    await listening.saveTests(db, { tests: [n4] }, now);
    const round = await listening.today(db, dayStart, now, 3, 0, 'changed');
    // The N4 test is the next exam's, left aside while the round has others.
    expect(round.questions.map((q) => `${q.level} ${q.part}-${q.number}`)).toEqual(['N5 1-2']);
    expect(round.left).toBe(2);
    expect((await listening.today(db, dayStart, now, 1, 0, 'changed')).questions).toHaveLength(1);
    // "3 more" after a round: three, not the round's and three.
    expect((await listening.today(db, dayStart, now, 1, 3, 'changed')).questions).toHaveLength(1);
    expect((await listening.stats(db)).traps.find((t) => t.kind === 'rejected')).toEqual({ kind: 'rejected', count: 1, left: 1 });
    // An answer whose right answer isn't known yet isn't counted, nor is it in a round.
    await listening.answer(db, q2.id, 1, now);
    await db.prepare('UPDATE listening_questions SET answer = NULL WHERE id = ?').bind(q2.id).run();
    expect((await listening.stats(db)).answered).toBe(2);
    expect((await listening.today(db, dayStart, now, 3, 0, 'changed')).questions.map((q) => q.level)).toEqual(['N4']);
  });

  it('takes the exam on the newest test not heard, keeps its answers, and scores it by part', async () => {
    await listening.saveTests(db, { tests: [sample(), sample({ title: 'N5 practice 2', videoId: 'ylaULLo6r0w' })] }, now);
    const state = await listening.exams(db, dayStart);
    expect(state).toMatchObject({ going: null, dueIn: 0, taken: [], next: { title: 'N5 practice 2', questions: 3 } });
    expect(state.next!.minutes).toBe(2);
    // The day's questions leave the exam's test aside while others are left.
    const day = await listening.today(db, dayStart, now, 3, 3);
    expect(new Set(day.questions.map((q) => q.testTitle))).toEqual(new Set(['N5 practice 1']));
    expect(day.exam).toBe('due');

    const exam = await listening.startExam(db, state.next!.testId, now);
    expect(exam.questions.map((q) => `${q.part}-${q.number}`)).toEqual(['1-1', '1-2', '4-1']);
    // No answers shown before it's finished.
    expect(exam.questions.every((q) => q.answer === null)).toBe(true);
    await expect(listening.startExam(db, state.next!.testId, now)).rejects.toThrow('an exam is going on');
    expect((await listening.today(db, dayStart, now, 3)).exam).toBe('going');

    const [q1, q2, q4] = exam.questions;
    expect(await listening.examAnswer(db, exam.id, q1.id, 3, now)).toEqual({ finished: false });
    // Answering again changes nothing: the first counts.
    await listening.examAnswer(db, exam.id, q1.id, 1, now);
    expect((await listening.exam(db, exam.id)).questions[0]).toMatchObject({ examPicked: 3, picked: 3 });
    // The day's questions leave out the exam's test while it goes on.
    expect((await listening.today(db, dayStart, now, 3, 6)).questions.every((q) => q.testTitle === 'N5 practice 1')).toBe(true);
    await expect(listening.examAnswer(db, exam.id, q2.id, 5, now)).rejects.toThrow('picked must be 1–4');
    await listening.examAnswer(db, exam.id, q2.id, 2, now);
    // No answer in time: none kept as the question's first answer.
    expect(await listening.examAnswer(db, exam.id, q4.id, null, now)).toEqual({ finished: true });
    await expect(listening.examAnswer(db, exam.id, q4.id, 1, now)).rejects.toThrow('the exam is finished');
    // Not due again until 14 days on, counted in study days.
    const onDay = (n: number) => new Date(dayStart.getTime() + n * 86_400_000);
    expect((await listening.exams(db, onDay(13))).dueIn).toBe(1);
    expect((await listening.exams(db, onDay(14))).dueIn).toBe(0);

    const done = await listening.exam(db, exam.id);
    expect(done.questions.map((q) => [q.examPicked, q.picked, q.answer])).toEqual([
      [3, 3, 3],
      [2, 2, null],
      [null, null, 2],
    ]);
    expect(done.parts).toEqual([
      { part: 1, total: 2, known: 1, unknown: 1, right: 1 },
      { part: 4, total: 1, known: 1, unknown: 0, right: 0 },
    ]);
    const after = await listening.exams(db, dayStart);
    expect(after).toMatchObject({ going: null, next: { title: 'N5 practice 1' }, dueIn: 14, taken: [{ id: exam.id }] });
    // Deleting the test takes its exam with it.
    await listening.deleteTest(db, done.testId);
    expect((await listening.exams(db, dayStart)).taken).toEqual([]);
  });

  it('keeps no answer in time as none, even with a pick after it; ends early; one exam at a time', async () => {
    await listening.saveTests(db, { tests: [sample(), sample({ title: 'N5 practice 2', videoId: 'ylaULLo6r0w' })] }, now);
    const [t1, t2] = await listening.listTests(db);
    const exam = await listening.startExam(db, t2.id, now);
    await expect(listening.startExam(db, t1.id, now)).rejects.toThrow('an exam is going on');
    const q = exam.questions[0];
    await listening.examAnswer(db, exam.id, q.id, null, now);
    await listening.examAnswer(db, exam.id, q.id, 2, now);
    expect((await listening.exam(db, exam.id)).questions[0]).toMatchObject({ examPicked: null, picked: null });
    // Ended where it is: the rest not reached stay unheard.
    const done = await listening.finishExam(db, exam.id, now);
    expect(done.finishedAt).not.toBeNull();
    expect(done.questions.filter((x) => x.answered)).toHaveLength(1);
    expect((await listening.today(db, dayStart, now, 3, 6)).questions.some((x) => x.testTitle === 'N5 practice 2')).toBe(true);
  });

  it('leaves the next exam’s test aside in a trap round too, while the round has others', async () => {
    const trap = { key: { text: 'k', why: 'w' }, traps: [{ kind: 'changed', text: 'a' }] } as never;
    const withTrap = (videoId: string, title: string) => sample({ videoId, title, questions: sample().questions.map((x) => (x.part <= 2 ? { ...x, answer: 1, notes: trap } : x)) });
    await listening.saveTests(db, { tests: [withTrap('TaXw3mCphMo', 'N5 practice 1'), withTrap('ylaULLo6r0w', 'N5 practice 2')] }, now);
    const round = await listening.today(db, dayStart, now, 3, 6, 'changed');
    expect(new Set(round.questions.map((x) => x.testTitle))).toEqual(new Set(['N5 practice 1']));
    // Once the others are answered, the round takes it.
    for (const x of round.questions) await listening.answer(db, x.id, 1, now);
    expect((await listening.today(db, dayStart, now, 3, 6, 'changed')).questions.map((x) => x.testTitle)).toContain('N5 practice 2');
  });

  it('starts an exam only on a test none of whose questions you have heard', async () => {
    await listening.saveTests(db, { tests: [sample()] }, now);
    const [q] = (await listening.today(db, dayStart, now, 1)).questions;
    await listening.answer(db, q.id, 1, now);
    expect((await listening.exams(db, dayStart)).next).toBeNull();
    await expect(listening.startExam(db, q.testId, now)).rejects.toThrow('none of whose questions you have heard');
  });

  it('gives a question’s words with the ones you have, and where', async () => {
    const words = [{ word: '持ってくる', reading: 'もってくる' }, { word: '緑', reading: 'みどり' }, { word: '箱', reading: 'はこ' }];
    await listening.saveTests(db, { tests: [sample({ questions: [{ ...sample().questions[1], words }] })] }, now);
    const t = now.toISOString();
    await db.prepare("INSERT INTO lists (id, name, weight, created_at, updated_at) VALUES (90, 'Genki', 1, ?, ?), (91, 'listening', 1, ?, ?)").bind(t, t, t, t).run();
    const add = async (kana: string, kanji: string | null, lists: number[]) => {
      const { id } = (await db
        .prepare(`INSERT INTO words (kana, kanji, senses, core_meaning, source, source_order, status, list_id, created_at, updated_at) VALUES (?, ?, '["x"]', 'x', 'dict', 1, 'inbox', ?, ?, ?) RETURNING id`)
        .bind(kana, kanji, lists[0] ?? null, t, t)
        .first<{ id: number }>())!;
      for (const l of lists) await db.prepare('INSERT INTO list_words (list_id, word_id, position, added_at) VALUES (?, ?, 1, ?)').bind(l, id, t).run();
    };
    // In Genki first, then Listening too: Listening is the one shown.
    await add('みどり', '緑', [90, 91]);
    await add('はこ', '箱', []);
    await add('もってくる', null, [90]);
    const [q] = (await listening.today(db, dayStart, now, 3)).questions;
    await expect(listening.questionWords(db, q.id)).rejects.toThrow('answer the question first');
    await listening.answer(db, q.id, 1, now);
    expect(await listening.questionWords(db, q.id)).toEqual([
      { ...words[0], mine: null },
      { ...words[1], mine: { listName: 'listening' } },
      { ...words[2], mine: { listName: null } },
    ]);
    // A newer file without words takes them away.
    await listening.saveTests(db, { tests: [sample()] }, now);
    expect(await listening.questionWords(db, q.id)).toEqual([]);
    await expect(listening.questionWords(db, 9999)).rejects.toThrow('question not found');
  });

  it('adds a test and lists it with what you have answered', async () => {
    expect(await listening.saveTests(db, { tests: [sample()] }, now)).toEqual({ added: 1, updated: 0 });
    const [t] = await listening.listTests(db);
    expect(t).toMatchObject({ level: 'N5', title: 'N5 practice 1', videoId: 'TaXw3mCphMo', questions: 3, answered: 0, right: 0 });
  });

  it('refuses a broken file with its first problem', async () => {
    await expect(listening.saveTests(db, { tests: [{ ...sample(), videoId: 'x' }] }, now)).rejects.toThrow('videoId must be a YouTube video id or address');
    await expect(listening.saveTests(db, { tests: [sample(), sample()] }, now)).rejects.toThrow('the same video is in the file twice');
  });

  it('gives today’s questions in order, without answers, and the first answer counts', async () => {
    await listening.saveTests(db, { tests: [sample()] }, now);
    const day = await listening.today(db, dayStart, now, 2);
    expect(day.questions.map((q) => `${q.part}-${q.number}`)).toEqual(['1-1', '1-2']);
    expect(day.questions[0]).not.toHaveProperty('answer');
    expect(day.questions[0]).not.toHaveProperty('transcript');
    expect(day.left).toBe(3);

    const first = day.questions[0].id;
    expect(await listening.answer(db, first, 1, now)).toEqual({ picked: 1, answer: 3, correct: false, transcript: 'スパゲティを2つとりんごジュースを1つお願いします。', notes: null });
    // A second try changes nothing.
    expect(await listening.answer(db, first, 3, now)).toMatchObject({ picked: 1, correct: false });

    const later = await listening.today(db, dayStart, now, 2);
    expect(later.answeredToday).toBe(1);
    expect(later.questions.map((q) => `${q.part}-${q.number}`)).toEqual(['1-2']);
    expect(later.answeredAt).toEqual([now.toISOString()]);
    // More after the day's are done.
    expect((await listening.today(db, dayStart, now, 1, 2)).questions.map((q) => `${q.part}-${q.number}`)).toEqual(['1-2', '4-1']);
  });

  it('shows the video’s answer up to the next question’s bell, 20 s at most', async () => {
    await listening.saveTests(db, { tests: [sample()] }, now);
    const day = await listening.today(db, dayStart, now, 3);
    // 1-1 ends at 150 and 1-2 starts at 161: its bell rings at 158. 1-2 has 1144 s to the next, so 20 s.
    expect(day.questions.map((q) => revealEnd(q.end, q.nextStart))).toEqual([158, 230, 1395]);
    // Never into the next question, even when it comes right after.
    expect(revealEnd(100, 102)).toBe(101);
    expect(revealEnd(100, 100.5)).toBe(100.5);
  });

  it('gives the day’s questions from the hardest level with questions left, or the one chosen', async () => {
    await listening.saveTests(db, { tests: [sample(), sample({ level: 'N4', title: 'N4 practice 1', videoId: 'ylaULLo6r0w', questions: [sample().questions[1]] })] }, now);
    const day = await listening.today(db, dayStart, now, 3);
    expect([day.level, day.chosen, day.levels, day.left, day.leftAll]).toEqual(['N4', false, ['N5', 'N4'], 1, 4]);
    expect(day.questions.map((q) => q.level)).toEqual(['N4']);
    // N4 done today: the day stays N4 (one level a day); the next day it's N5.
    await listening.answer(db, day.questions[0].id, 3, now);
    expect(await listening.today(db, dayStart, now, 3, 3)).toMatchObject({ level: 'N4', left: 0, leftAll: 3, questions: [] });
    const tomorrow = new Date(dayStart.getTime() + 86_400_000);
    expect((await listening.today(db, tomorrow, new Date(now.getTime() + 86_400_000), 3)).level).toBe('N5');
    // Chosen: N4 stays, with nothing left; null is every level; auto goes back to the hardest left.
    await listening.setLevel(db, 'N4', now);
    expect(await listening.today(db, tomorrow, now, 3, 3)).toMatchObject({ level: 'N4', chosen: true, left: 0, questions: [] });
    await listening.setLevel(db, null, now);
    expect(await listening.today(db, tomorrow, now, 3, 3)).toMatchObject({ level: null, chosen: true, left: 3 });
    expect(await listening.setLevel(db, 'auto', now)).toEqual({ level: 'auto' });
    expect(await listening.today(db, tomorrow, now, 3)).toMatchObject({ level: 'N5', chosen: false });
    await expect(listening.setLevel(db, 'N9', now)).rejects.toThrow('level must be one of');
  });

  it('learns an answer the file didn’t have from you, once, and scores your pick by it', async () => {
    await listening.saveTests(db, { tests: [sample()] }, now);
    const q = (await listening.today(db, dayStart, now, 3)).questions[1];
    await expect(listening.setAnswer(db, q.id, 2)).rejects.toThrow('answer the question first');
    expect(await listening.answer(db, q.id, 2, now)).toMatchObject({ picked: 2, answer: null, correct: null });
    // Left without telling it: it comes first next time, with your pick, beyond the day's.
    const next = await listening.today(db, dayStart, now, 2);
    expect(next.questions.map((x) => [x.id, x.picked])).toEqual([[q.id, 2], [expect.any(Number), null]]);
    expect(await listening.setAnswer(db, q.id, 2)).toMatchObject({ answer: 2, correct: true });
    // Once: a known answer changes only with a new file.
    await expect(listening.setAnswer(db, q.id, 3)).rejects.toThrow('its answer is already known');
    expect((await listening.listTests(db))[0]).toMatchObject({ answered: 1, right: 1 });
  });

  it('keeps a question’s notes, tells them with the answer, and lets you put a drafted answer right', async () => {
    const notes = {
      key: { text: 'いえ、ジュースは1つです。', start: 134, end: 136.5, why: 'First two juices, then she corrects it to one.' },
      traps: [{ kind: 'changed' as const, text: 'スパゲッティとりんごジュースを2つですね。' }],
    };
    const test = sample();
    test.questions[1] = { ...test.questions[1], notes };
    await listening.saveTests(db, { tests: [test] }, now);
    const q = (await listening.today(db, dayStart, now, 3)).questions[0];
    expect(await listening.answer(db, q.id, 1, now)).toMatchObject({ answer: 3, correct: false, notes });
    // The video shows 1: yours, and it stays when the file comes again.
    expect(await listening.setAnswer(db, q.id, 1, true)).toMatchObject({ answer: 1, correct: true });
    await listening.saveTests(db, { tests: [test] }, now);
    expect(await listening.answer(db, q.id, 1, now)).toMatchObject({ answer: 1, correct: true });
  });

  it('checks the notes in a file', () => {
    const q = sample().questions[0];
    const check = (notes: unknown) => checkListeningTest({ ...sample(), questions: [{ ...q, notes }] }).problems;
    expect(check({ key: { text: 'はい', why: 'yes' }, traps: [{ kind: 'wrongForm', text: 'いいえ', option: 3 }] })).toEqual([]);
    expect(check({ key: { text: '', why: 'x' } })).toEqual(['test, question 1: notes: key must have text and why, each 1–300 characters']);
    const at = 'test, question 1: notes:';
    expect(check({ key: { text: 'a', why: 'b', start: 5 } })).toEqual([`${at} key start and end must be seconds within the question, end after start`]);
    expect(check({ key: { text: 'a', why: 'b', start: 0, end: 4000 } })).toEqual([`${at} key start and end must be seconds within the question, end after start`]);
    expect(check({ key: { text: 'a', why: 'b' }, traps: [{ kind: 'guess', text: 'x' }] })[0]).toMatch(/trap 1 kind must be one of rejected/);
    expect(check({ key: { text: 'a', why: 'b' }, traps: [{ kind: 'toString', text: 'x', option: 1 }] })[0]).toMatch(/trap 1 kind must be one of/);
    expect(check({ key: { text: 'a', why: 'b' }, traps: [{ kind: 'rejected', text: 'x', option: 4 }] })).toEqual([`${at} trap 1 option must be one of the answers`]);
    expect(check({ key: { text: 'a', why: 'b' }, traps: [{ kind: 'rejected', text: 'x' }] })).toEqual([`${at} trap 1 option must be one of the answers`]);
    expect(check({ key: { text: 'a', why: 'b' }, traps: [{ kind: 'rejected', text: 'x', option: 2 }] })).toEqual([`${at} trap 1 option is the right answer`]);
    expect(check({ key: { text: 'a', why: 'b' }, traps: [{ kind: 'rejected', text: 'x', option: 1 }, { kind: 'changed', text: 'y', option: 1 }] })).toEqual([`${at} trap 2 option is named twice`]);
    expect(check({ key: { text: 'a', why: 'b' }, traps: 'none' })).toEqual([`${at} traps must be a list`]);
    expect(check('notes')).toEqual([`${at} must be an object with key and traps`]);
    // Parts 1 and 2: the answers are pictures, so a trap names none.
    const picture = { ...sample().questions[1], notes: { key: { text: 'a', why: 'b' }, traps: [{ kind: 'rejected', text: 'x', option: 1 }] } };
    expect(checkListeningTest({ ...sample(), questions: [picture] }).problems).toEqual([`${at} trap 1 can't name an answer: in parts 1 and 2 the answers are pictures`]);
  });

  it('keeps an answer you told from the video over a newer file’s', async () => {
    await listening.saveTests(db, { tests: [sample()] }, now);
    const q = (await listening.today(db, dayStart, now, 3)).questions[1];
    await listening.answer(db, q.id, 2, now);
    await listening.setAnswer(db, q.id, 4);
    const drafted = sample();
    drafted.questions[2] = { ...drafted.questions[2], answer: 1 };
    await listening.saveTests(db, { tests: [drafted] }, now);
    expect(await listening.answer(db, q.id, 2, now)).toMatchObject({ answer: 4 });
    // A file with fewer answers drops it, to ask again.
    drafted.questions[2] = { ...drafted.questions[2], options: 3, answer: null };
    await listening.saveTests(db, { tests: [drafted] }, now);
    expect(await listening.answer(db, q.id, 2, now)).toMatchObject({ answer: null });
  });

  it('updates a test from a newer file, keeping your answers and answers you told it', async () => {
    await listening.saveTests(db, { tests: [sample()] }, now);
    const [a, b] = (await listening.today(db, dayStart, now, 3)).questions;
    await listening.answer(db, a.id, 3, now);
    const fixed = sample({ title: 'N5 practice 1 (checked)' });
    fixed.questions = fixed.questions.filter((q) => q.part === 1).map((q) => ({ ...q, end: q.end + 2, transcript: `${q.transcript}（直した）` }));
    expect(await listening.saveTests(db, { tests: [fixed] }, now)).toEqual({ added: 0, updated: 1 });
    const [t] = await listening.listTests(db);
    expect(t).toMatchObject({ title: 'N5 practice 1 (checked)', questions: 2, answered: 1, right: 1 });
    const left = await listening.today(db, dayStart, now, 3);
    expect(left.questions).toEqual([expect.objectContaining({ id: b.id, end: 212, picked: null })]);
    // You tell b's answer; a file with fewer answers drops it where it no longer fits.
    await listening.answer(db, b.id, 4, now);
    await listening.setAnswer(db, b.id, 4);
    const three = { ...fixed, questions: fixed.questions.map((q) => ({ ...q, options: 3, answer: null })) };
    await listening.saveTests(db, { tests: [three] }, now);
    // a keeps 3 (still one of three); b's 4 is gone, so it's asked again.
    expect((await listening.listTests(db))[0]).toMatchObject({ answered: 2, right: 1 });
    expect((await listening.today(db, dayStart, now, 0)).questions).toEqual([expect.objectContaining({ id: b.id, picked: 4 })]);
  });

  it('moves where a question ends, within reason', async () => {
    await listening.saveTests(db, { tests: [sample()] }, now);
    const [q] = (await listening.today(db, dayStart, now, 1)).questions;
    expect(await listening.setEnd(db, q.id, 150.04)).toEqual({ end: 150 });
    expect((await listening.today(db, dayStart, now, 1)).questions[0].end).toBe(150);
    await expect(listening.setEnd(db, q.id, 100)).rejects.toThrow('end must come after the start');
  });

  it('deletes a test with its answers', async () => {
    await listening.saveTests(db, { tests: [sample()] }, now);
    const [q] = (await listening.today(db, dayStart, now, 1)).questions;
    await listening.answer(db, q.id, 3, now);
    await listening.deleteTest(db, q.testId);
    expect(await listening.listTests(db)).toEqual([]);
    expect((await listening.today(db, dayStart, now, 3)).answeredAt).toEqual([]);
    await expect(listening.deleteTest(db, q.testId)).rejects.toThrow('test not found');
  });
});

describe('a draft from captions', () => {
  // Made up in the shape of YouTube's automatic captions of a practice test.
  const captions = [
    '0:18 問題1。問題1では初めに質問を聞いて',
    '0:47 では練習しましょう。[ベル]',
    '0:54 0',
    '0:55 練習の話です。',
    '1:42 では始めます。[ベル]',
    '1:47 1番',
    '1:49 店で女の人と店の人が話しています。',
    '1:55 女の人は何を買いますか?',
    '2:24 女の人は何を買いますか?',
    '2:38 [ベル]',
    '2:41 2',
    '2:41 番',
    '2:42 男の人は何時に行きますか?',
    '2:50 3時です。',
    '3:20 問題4は絵などがありません。',
    '3:30 では始めます。[ベル]',
    '3:34 1',
    '3:34 番お国はどちらですか?',
    '3:42 18',
    '3:43 時です。',
    '3:46 2',
    '3:48 アメリカです。',
    '3:51 3',
    '3:52 部屋です。問題',
    '3:59 [ベル]',
    '4:02 4',
  ].join('\n');

  it('cuts the questions at their numbers and bells, leaving out the practice', () => {
    const { questions: qs, missing } = draftQuestions(readCaptions(captions));
    expect(missing).toEqual([]);
    expect(qs.map((q) => [q.part, q.number, q.start, q.options])).toEqual([
      [1, 1, 107, 4],
      [1, 2, 161, 4],
      [4, 1, 214, 3],
    ]);
    // Ends a little after the last line said: the question asked again.
    expect(qs[0].end).toBeCloseTo(144 + 12 * 0.2 + 0.8);
    expect(qs[0].transcript).toBe('店で女の人と店の人が話しています。\n女の人は何を買いますか?\n女の人は何を買いますか?');
    // Each answer on its line, a glued number split off, the next part's header dropped.
    expect(qs[2].transcript).toBe('お国はどちらですか?\n1. 8時です。\n2. アメリカです。\n3. 部屋です。');
  });

  it('finds the rest of a part after a missed number, a bell glued to a line, and a header cut in two', () => {
    const lines = [
      '0:10 問題3',
      '0:20 では始めます。[ベル]１番',
      '0:21 何と言いますか?',
      '0:30 1',
      '0:31 はい。',
      '0:40 [ベル]',
      '0:41 えっと',
      '0:42 2番',
      '0:50 [ベル]',
      '0:51 3番',
      '0:52 友達に何と言いますか?',
      '0:55 1、おはよう。',
      '0:58 どうぞ。問題',
      '1:05 4では絵がありません。',
      '1:10 [ベル]',
      '1:12 一番 お国はどちらですか?',
    ].join('\n');
    const { questions, missing } = draftQuestions(readCaptions(lines));
    expect(questions.map((q) => `${q.part}-${q.number}`)).toEqual(['3-1', '3-3', '4-1']);
    expect(missing).toEqual(['3-2']);
    expect(questions[1].transcript).toBe('友達に何と言いますか?\n1. おはよう。\nどうぞ。');
    expect(questions[2].transcript).toBe('お国はどちらですか?');
  });

  it('takes a pause for the bell in captions without bells, and a lone 番 or number for the next question', () => {
    const lines = [
      '0:10 問題3',
      '0:15 1番いいものは',
      '0:22 4番です。では始めます。',
      '0:25 1',
      '0:25 番',
      '0:32 何と言いますか?',
      '0:34 1',
      '0:35 はい。',
      '0:37 2',
      '0:38 いいえ。',
      '0:55 番',
      '0:57 友達に何と言いますか?',
      '0:59 1',
      '1:00 どうぞ。',
      '1:20 3番。今何時?',
      '1:22 1',
      '1:23 3時です。',
      '1:40 4',
      '1:41 お',
      '1:42 茶です。',
      // The next part's header, 問題 not heard.
      '2:00 4',
      '2:01 問題4では絵などがありません。',
    ].join('\n');
    const { questions, missing } = draftQuestions(readCaptions(lines));
    expect(missing).toEqual([]);
    expect(questions.map((q) => [q.part, q.number, q.start])).toEqual([
      [3, 1, 25],
      [3, 2, 55],
      [3, 3, 80],
      [3, 4, 100],
    ]);
    // An answer's number, said soon after, isn't a question's.
    expect(questions[0].transcript).toBe('何と言いますか?\n1. はい。\n2. いいえ。');
    expect(questions[2].transcript).toBe('今何時?\n1. 3時です。');
    expect(questions[3]).toMatchObject({ transcript: 'お茶です。', end: 103.6 });
  });

  it('without bells, keeps an answer number said after a pause, counts a pause past a sound, and skips 番目 and a split 番いいもの', () => {
    const lines = [
      '0:10 問題4',
      '0:12 1',
      '0:12 番いいものは',
      '0:16 1番です。では始めます。',
      '0:30 1番どこですか?',
      '0:44 1',
      '0:45 駅です。',
      '0:47 2',
      '0:48 右です。',
      '1:00 [音楽]',
      '1:01 2番',
      '1:03 2番目の角ですか?',
      '1:20 3',
      '1:21 人で行きます。',
    ].join('\n');
    const { questions, missing } = draftQuestions(readCaptions(lines));
    expect(missing).toEqual([]);
    expect(questions.map((q) => [q.part, q.number, q.start])).toEqual([
      [4, 1, 30],
      [4, 2, 61],
    ]);
    // "1" after a 13 s pause is an answer's number, kept.
    expect(questions[0].transcript).toBe('どこですか?\n1. 駅です。\n2. 右です。');
    // 2番目 and "3" + 人 (a count) start no question.
    expect(questions[1].transcript).toBe('2番目の角ですか?\n3人で行きます。');
  });

  it('takes 番いい as a question number when the captions have bells', () => {
    const lines = ['0:10 問題1', '0:20 [ベル]', '0:21 1番いい天気ですね。', '0:40 [ベル]', '0:41 2番', '0:42 何時ですか?'].join('\n');
    expect(draftQuestions(readCaptions(lines)).questions.map((q) => q.number)).toEqual([1, 2]);
  });

  it('takes a pause for a bell only from 6 s', () => {
    // "はい。" is said by 0:22.4; the next line comes 5.9 s or 6.1 s after.
    const draft = (at: string) => draftQuestions(readCaptions(['0:10 問題3', '0:15 では始めます。', '0:20 1番', '0:21 はい。', `${at} 番`, '0:40 いいえ。'].join('\n')));
    expect(draft('0:28.3').questions.map((q) => q.number)).toEqual([1]);
    expect(draft('0:28.5').questions.map((q) => q.number)).toEqual([1, 2]);
  });

  it('reads WebVTT captions, dropping the repeated lines', () => {
    const vtt = [
      'WEBVTT',
      '',
      '00:01:47.000 --> 00:01:49.000',
      '1番',
      '',
      '00:01:49.000 --> 00:01:52.000',
      '1番',
      '店で<00:01:50.000><c>女の人と</c>',
      '',
      '00:01:52.000 --> 00:01:55.000',
      '店で女の人と',
      '話しています。',
    ].join('\n');
    expect(readCaptions(vtt)).toEqual([
      { at: 107, text: '1番' },
      { at: 109, text: '店で女の人と', last: 110 },
      { at: 112, text: '話しています。' },
    ]);
    // A question ends a second after its last word, when the captions time words.
    const timed = ['WEBVTT', '', '00:00:18.000 --> 00:00:20.000', '問題1', '', '00:01:40.000 --> 00:01:41.000', '[ベル]', '', '00:01:47.000 --> 00:01:49.000', '1番', '', '00:02:24.600 --> 00:02:38.500', '店<00:02:24.840><c>の</c><00:02:28.720><c>?</c>', ''].join('\n');
    expect(draftQuestions(readCaptions(timed)).questions[0]).toMatchObject({ start: 107, end: 149.7 });
  });

  it('runs an N4 question through its bells to the question asked again, and keeps a bell said again soon', () => {
    // N4 part 2: the question, time to read, a bell, the talk, a bell, the question again, a bell, the next one.
    const cue = (at: string, ...rows: string[]) => [`00:${at}.000 --> 00:${at}.500`, ...rows, ''];
    const vtt = [
      'WEBVTT',
      '',
      ...cue('10:31', '問題2では'),
      ...cue('11:06', '[音楽][ベル]'),
      ...cue('11:08', '1<00:11:09.000><c>番</c>'),
      ...cue('11:14', '1番', '女の人はいつ返しますか?'),
      ...cue('11:40', '[ベル]'),
      ...cue('11:43', 'うん。何?'),
      ...cue('12:28', '[ベル]'),
      ...cue('12:32', '女の人はいつ返しますか?'),
      ...cue('12:49', '[ベル]'),
      ...cue('12:52', '2<00:12:52.839><c>番</c>'),
      ...cue('12:54', '2番', 'ケーキはいくらですか?'),
    ].join('\n');
    const { questions, missing } = draftQuestions(readCaptions(vtt));
    expect(missing).toEqual([]);
    expect(questions.map((q) => [q.number, q.start])).toEqual([
      [1, 668],
      [2, 772],
    ]);
    expect(questions[0].end).toBeGreaterThan(752);
    expect(questions[0].transcript).toBe('女の人はいつ返しますか?\nうん。\n何?\n女の人はいつ返しますか?');
  });
});
