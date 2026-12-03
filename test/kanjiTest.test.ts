import { describe, expect, it } from 'vitest';
import { KANJI_LESSONS, lessonOf, TEST_KANJI } from '../shared/kanjiLessons';
import { knownKanji, orderQuestions, promptParts, readingTraps, similarKanji, testIn, testQuestions, type QuestionKind, type TestKanji, type TestWord } from '../shared/kanjiTest';

const fixed = () => 0.5;
const k = (literal: string, similar: string[] = []): TestKanji => ({ literal, lesson: lessonOf(literal) ?? 0, meanings: [], readings: [], similar });

describe('the kanji test set', () => {
  it('has twenty lessons of ten kanji, none twice', () => {
    expect(KANJI_LESSONS).toHaveLength(20);
    for (const l of KANJI_LESSONS) expect([...l.kanji]).toHaveLength(10);
    expect(new Set(TEST_KANJI).size).toBe(200);
    expect(lessonOf('遠')).toBe(2);
    expect(lessonOf('猫')).toBeNull();
  });
});

describe('look-alikes', () => {
  it('are the kanji sharing most parts, then closest in strokes', () => {
    const pool = [
      { literal: '遠', parts: ['辶', '土', '口', '衣'], strokes: 13 },
      { literal: '近', parts: ['辶', '斤'], strokes: 7 },
      { literal: '園', parts: ['囗', '土', '口', '衣'], strokes: 13 },
      { literal: '道', parts: ['辶', '首'], strokes: 12 },
      { literal: '猫', parts: ['犭', '艹', '田'], strokes: 11 },
    ];
    expect(similarKanji(pool[0], pool)).toEqual(['園', '道', '近']);
    expect(similarKanji(pool[0], pool, 1)).toEqual(['園']);
    expect(similarKanji({ literal: '〇', strokes: 1 }, pool)).toEqual([]);
  });
});

describe('test questions', () => {
  const words: TestWord[] = [
    { id: 1, kanji: '遠い', kana: 'とおい', coreMeaning: 'far' },
    { id: 2, kanji: '猫', kana: 'ねこ', coreMeaning: 'cat' },
    { id: 3, kanji: '住所', kana: 'じゅうしょ', coreMeaning: 'address' },
  ];
  const kanji = [k('遠', ['園', '道', '近']), k('住'), k('所')];
  const all = new Set<QuestionKind>(['reading', 'writing', 'lookalike', 'meaning']);

  it('asks about each word using a test kanji, and each kanji’s meaning', () => {
    const qs = testQuestions(words, kanji, all, fixed);
    expect(qs.map((q) => q.key)).toEqual(['reading:1', 'writing:1', 'lookalike:1', 'reading:3', 'writing:3', 'meaning:遠', 'meaning:住', 'meaning:所']);
    const look = qs.find((q) => q.kind === 'lookalike')!;
    expect(look.kind === 'lookalike' && [...look.choices].sort()).toEqual(['園い', '近い', '遠い', '道い'].sort());
    expect(qs.find((q) => q.key === 'reading:3')!.kanji).toEqual(['住', '所']);
  });

  it('asks a word’s other known kanji with it, and gives the rest', () => {
    const words2: TestWord[] = [{ id: 4, kanji: '自動販売機', kana: 'じどうはんばいき', coreMeaning: 'vending machine' }];
    const [q] = testQuestions(words2, [k('売')], new Set(['writing']), fixed, new Set(['自', '動', '日']));
    expect(q.kanji).toEqual(['自', '動', '売']);
  });

  it('asks only the kinds chosen', () => {
    expect(testQuestions(words, kanji, new Set(['meaning']), fixed).map((q) => q.key)).toEqual(['meaning:遠', 'meaning:住', 'meaning:所']);
  });

  it('puts the most missed first when asked', () => {
    const qs = testQuestions(words, kanji, new Set(['reading']), fixed);
    const stats = { 'reading:3': { misses: 3, rights: 1 }, 'reading:1': { misses: 1, rights: 0 } };
    expect(orderQuestions(qs, 'weakest', stats, fixed).map((q) => q.key)).toEqual(['reading:3', 'reading:1']);
  });
});

describe('the kanji you should know', () => {
  const lesson = (n: number, kanji: [string, boolean][]) => ({ lesson: n, theme: '', kanji: kanji.map(([literal, later]) => ({ ...k(literal), lesson: n, later })) });

  it('takes the test’s word for its kanji, and the N5 kanji for the rest', () => {
    const known = knownKanji([lesson(9, [['病', false]]), lesson(20, [['死', false], ['売', true]])]);
    expect(known.has('病')).toBe(true);
    expect(known.has('死')).toBe(true);
    // Put off for later: not known yet.
    expect(known.has('売')).toBe(false);
    // N5, not on the test.
    expect(known.has('日')).toBe(true);
    // Neither.
    expect(known.has('販')).toBe(false);
  });
});

describe('what a question gives and asks', () => {
  const kako = { kanji: '過去', kana: 'かこ', furigana: [['過', 'か'], ['去', 'こ']] as [string, string][] };

  it('gives the kanji not asked with their reading, and asks the rest', () => {
    expect(promptParts(kako, ['去'])).toEqual([
      { kind: 'given', text: '過', reading: 'か' },
      { kind: 'asked', text: '去', reading: 'こ' },
    ]);
    // Okurigana stay as they are.
    expect(promptParts({ kanji: '夜明け', kana: 'よあけ', furigana: [['夜', 'よ'], ['明', 'あ'], ['け']] }, ['夜'])).toEqual([
      { kind: 'asked', text: '夜', reading: 'よ' },
      { kind: 'given', text: '明', reading: 'あ' },
      { kind: 'kana', text: 'け' },
    ]);
  });

  it("asks the whole word when every kanji is asked, or the reading can't be split by kanji", () => {
    expect(promptParts(kako, ['過', '去'])).toBeNull();
    // 今日 is read きょう as a whole: no reading of 今 alone.
    expect(promptParts({ kanji: '今日', kana: 'きょう', furigana: [['今日', 'きょう']] }, ['日'])).toBeNull();
  });
});

describe('reading traps', () => {
  it('names the small detail a reading got wrong, as the test’s choices do', () => {
    expect(readingTraps('じゅうしょ', 'じゅしょ')).toEqual(['long']);
    expect(readingTraps('とおい', 'toi')).toEqual(['long']);
    expect(readingTraps('だいどころ', 'たいところ')).toEqual(['voicing']);
    expect(readingTraps('しゃしん', 'しやしん')).toEqual(['small']);
    expect(readingTraps('はっぽん', 'はぽん')).toEqual(['sokuon']);
    expect(readingTraps('がっこう', 'かこう')).toEqual(['voicing', 'sokuon']);
    expect(readingTraps('じゅうしょ', 'すみところ')).toEqual([]);
    expect(readingTraps('じゅうしょ', 'じゅうしょ')).toEqual([]);
  });
});

describe('the test countdown', () => {
  it('says how many days are left, in local time', () => {
    const now = new Date(2026, 11, 3, 23, 30);
    expect(testIn('2026-12-16', now)).toBe('Test in 13 days');
    expect(testIn('2026-12-04', now)).toBe('Test tomorrow');
    expect(testIn('2026-12-03', now)).toBe('Test today');
    expect(testIn('2026-12-02', now)).toBeNull();
    expect(testIn(null, now)).toBeNull();
  });
});
