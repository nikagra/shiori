import { describe, expect, it } from 'vitest';
import { KANJI_LESSONS, lessonOf, TEST_KANJI } from '../shared/kanjiLessons';
import { orderQuestions, pickGo, readSavedGo, readingTraps, similarKanji, testIn, kanjiToWrite, testQuestions, writingPrompt, type QuestionKind, type TestKanji, type TestWord } from '../shared/kanjiTest';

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

describe('a go', () => {
  const words: TestWord[] = [1, 2, 3, 4, 5].map((id) => ({ id, kanji: '遠い', kana: 'とおい', coreMeaning: 'far', furigana: null }));
  const qs = testQuestions(words, [k('遠')], new Set(['reading']), fixed);

  it('takes them all when they fit, or no size is set', () => {
    expect(pickGo(qs, 'shuffled', {}, 10, fixed)).toHaveLength(5);
    expect(pickGo(qs, 'shuffled', {}, null, fixed)).toHaveLength(5);
  });

  it('takes the ones not answered yet first when shuffled, so the next go carries on', () => {
    const stats = { 'reading:1': { misses: 0, rights: 1 }, 'reading:2': { misses: 0, rights: 1 }, 'reading:3': { misses: 1, rights: 0 } };
    expect(pickGo(qs, 'shuffled', stats, 2, fixed).map((q) => q.key).sort()).toEqual(['reading:4', 'reading:5']);
  });

  it('takes the missed, then the new, when weakest first', () => {
    const stats = { 'reading:1': { misses: 0, rights: 1 }, 'reading:2': { misses: 2, rights: 0 } };
    const go = pickGo(qs, 'weakest', stats, 3, fixed).map((q) => q.key);
    expect(go[0]).toBe('reading:2');
    expect(go).not.toContain('reading:1');
  });

  it('reads a saved go back, or nothing when it’s broken or finished', () => {
    const go = { queue: qs.map((q) => ({ q, retry: false })), index: 2, missed: [] };
    expect(readSavedGo(JSON.stringify(go))).toEqual(go);
    expect(readSavedGo(JSON.stringify({ ...go, index: 5 }))).toBeNull();
    expect(readSavedGo('{')).toBeNull();
    expect(readSavedGo(null)).toBeNull();
  });
});
