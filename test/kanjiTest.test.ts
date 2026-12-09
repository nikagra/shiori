import { describe, expect, it } from 'vitest';
import { KANJI_LESSONS } from '../shared/kanjiLessons';
import { orderQuestions, pickGo, readingTraps, similarKanji, testIn, kanjiToWrite, testQuestions, wordsForLessons, writingPrompt, type Question, type QuestionKind, type TestKanji, type TestWord } from '../shared/kanjiTest';

const fixed = () => 0.5;
const lessonOf = (literal: string) => KANJI_LESSONS.find((l) => l.kanji.includes(literal))?.lesson ?? null;
const k = (literal: string, similar: string[] = []): TestKanji => ({ literal, lesson: lessonOf(literal) ?? 0, meanings: [], readings: [], similar });

describe('the kanji test set', () => {
  it('has twenty lessons of ten kanji, none twice', () => {
    expect(KANJI_LESSONS).toHaveLength(20);
    for (const l of KANJI_LESSONS) expect([...l.kanji]).toHaveLength(10);
    expect(new Set(KANJI_LESSONS.flatMap((l) => [...l.kanji])).size).toBe(200);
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
    { id: 1, kanji: '遠い', kana: 'とおい', coreMeaning: 'far', furigana: null },
    { id: 2, kanji: '猫', kana: 'ねこ', coreMeaning: 'cat', furigana: null },
    { id: 3, kanji: '住所', kana: 'じゅうしょ', coreMeaning: 'address', furigana: null },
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

  it('asks only the kinds chosen', () => {
    expect(testQuestions(words, kanji, new Set(['meaning']), fixed).map((q) => q.key)).toEqual(['meaning:遠', 'meaning:住', 'meaning:所']);
  });

  it('puts the most missed first when asked', () => {
    const qs = testQuestions(words, kanji, new Set(['reading']), fixed);
    const stats = { 'reading:3': { misses: 3, rights: 1 }, 'reading:1': { misses: 1, rights: 0 } };
    expect(orderQuestions(qs, 'weakest', stats, fixed).map((q) => q.key)).toEqual(['reading:3', 'reading:1']);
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

describe('the Writing prompt', () => {
  it('blanks the kanji asked about, and writes out the others with their reading', () => {
    const word = { kanji: '過去', kana: 'かこ', furigana: [['過', 'か'], ['去', 'こ']] as [string, string][] };
    expect(writingPrompt(word, ['去'])).toEqual([
      { text: '過', reading: 'か', blank: false },
      { text: '去', reading: 'こ', blank: true },
    ]);
  });

  it('keeps okurigana as kana, and blanks a whole run it can’t split', () => {
    expect(writingPrompt({ kanji: '明るい', kana: 'あかるい', furigana: null }, ['明'])).toEqual([
      { text: '明', reading: 'あか', blank: true },
      { text: 'るい', blank: false },
    ]);
    expect(writingPrompt({ kanji: '過去', kana: 'かこ', furigana: null }, ['去'])).toEqual([{ text: '過去', reading: 'かこ', blank: true }]);
  });
});

describe('the kanji you should write', () => {
  const known = new Set(['自', '動', '病']);
  it('are the ones asked, test kanji for now, and other kanji you know', () => {
    // 売 asked; 自 and 動 known; 販 and 機 neither on the test nor known.
    expect(kanjiToWrite('自動販売機', ['売'], new Map(), known)).toEqual(['自', '動', '売']);
    // 死 is a test kanji for now from another lesson: written too.
    expect(kanjiToWrite('病死', ['病'], new Map([['死', { later: false }]]), new Set())).toEqual(['病', '死']);
  });

  it('lets the test decide for its own kanji, over what you know', () => {
    // 病 is known, but for later on the test: given.
    expect(kanjiToWrite('病死', ['死'], new Map([['病', { later: true }]]), known)).toEqual(['死']);
  });
});

describe('a go of some questions', () => {
  const q = (key: string): Question => ({ key, kind: 'meaning', kanji: [key] });
  const questions = ['a', 'b', 'c', 'd', 'e'].map(q);
  // a: missed; b: right; c, d, e: not answered yet.
  const stats = { a: { misses: 1, rights: 0 }, b: { misses: 0, rights: 1 } };
  const keys = (qs: { key: string }[]) => qs.map((x) => x.key);

  it('takes the missed, then the not answered yet, leaving the right ones for last', () => {
    expect(keys(pickGo(questions, 'weakest', stats, 3, fixed))[0]).toBe('a');
    expect(keys(pickGo(questions, 'weakest', stats, 4, fixed)).sort()).toEqual(['a', 'c', 'd', 'e']);
    expect(keys(pickGo(questions, 'shuffled', stats, 4, fixed)).sort()).toEqual(['a', 'c', 'd', 'e']);
  });

  it('asks all of them without a size, or with one at least as big', () => {
    expect(pickGo(questions, 'shuffled', stats, null, fixed)).toHaveLength(5);
    expect(pickGo(questions, 'shuffled', stats, 20, fixed)).toHaveLength(5);
  });
});

describe('the words of the lessons picked', () => {
  const word = (id: number, lessons?: number[]): TestWord => ({ id, kanji: '明日', kana: 'あした', coreMeaning: 'tomorrow', furigana: null, lessons });
  const words = [word(1), word(2, [2]), word(3, [10]), word(4, []), word(5, [2, 10])];

  it('takes a linked word only with its lesson, and any other word by its kanji', () => {
    expect(wordsForLessons(words, new Set([2])).map((w) => w.id)).toEqual([1, 2, 4, 5]);
    // A word in two lessons comes with either, once.
    expect(wordsForLessons(words, new Set([10])).map((w) => w.id)).toEqual([1, 3, 4, 5]);
    expect(wordsForLessons(words, new Set([2, 10])).map((w) => w.id)).toEqual([1, 2, 3, 4, 5]);
    expect(wordsForLessons(words, new Set()).map((w) => w.id)).toEqual([1, 4]);
  });
});
