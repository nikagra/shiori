import { describe, expect, it } from 'vitest';
import { KANJI_LESSONS } from '../shared/kanjiLessons';
import { orderQuestions, pickGo, questionTopic, retryPlace, SAME_WORD_GAP, spreadGap, spreadQuestions, readingTraps, similarKanji, testIn, kanjiToWrite, testQuestions, wordsForLessons, writingPrompt, type Question, type QuestionKind, type TestKanji, type TestWord } from '../shared/kanjiTest';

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

describe('spacing a word’s questions (Mikita, 1 Jan 2027)', () => {
  const word = (id: number, written: string): TestWord => ({ id, kanji: written, kana: 'か', coreMeaning: 'w', furigana: null });
  const ask = (w: TestWord, kinds: QuestionKind[]): Question[] =>
    kinds.map((kind) => (kind === 'lookalike' ? { key: `${kind}:${w.id}`, kind, word: w, kanji: [...w.kanji], target: w.kanji[0], choices: [w.kanji] } : { key: `${kind}:${w.id}`, kind: kind as 'reading' | 'writing', word: w, kanji: [...w.kanji] }));
  const meaning = (literal: string): Question => ({ key: `meaning:${literal}`, kind: 'meaning', kanji: [literal] });
  /** The fewest other questions between two about the same word. */
  const closest = (qs: Question[]) => {
    let min = Infinity;
    qs.forEach((q, i) => qs.slice(0, i).forEach((p, j) => questionTopic(p) === questionTopic(q) && (min = Math.min(min, i - j - 1))));
    return min;
  };
  /** A seeded random per test, so a test's orders don't depend on the others. */
  const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  };
  const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);
  const three: QuestionKind[] = ['reading', 'writing', 'lookalike'];

  it('keeps SAME_WORD_GAP others between two questions about one word when there are words enough, to the end of a go', () => {
    const batches = [
      [1, 2, 3, 4, 5, 6].flatMap((id) => ask(word(id, '朝'), three)),
      // A batch of three kanji: five words, one without look-alikes.
      [...[1, 2, 3, 4].flatMap((id) => ask(word(id, '昼'), three)), ...ask(word(5, '夜'), ['reading', 'writing'])],
    ];
    for (const qs of batches)
      for (const seed of SEEDS) {
        const spread = spreadQuestions(qs, seeded(seed));
        expect(spread.map((q) => q.key).sort()).toEqual(qs.map((q) => q.key).sort());
        expect(closest(spread)).toBeGreaterThanOrEqual(SAME_WORD_GAP);
      }
  });

  it('spaces them as far as a small batch allows', () => {
    const qs = [...ask(word(1, '朝'), three), ...ask(word(2, '昼'), ['reading', 'writing']), meaning('夜')];
    expect(spreadGap([3, 2, 1])).toBe(1);
    expect(spreadGap([3, 3, 3, 3, 2])).toBe(4);
    for (const seed of SEEDS) expect(closest(spreadQuestions(qs, seeded(seed)))).toBeGreaterThanOrEqual(1);
  });

  it('keeps words sharing a kanji apart where that costs no word its gap', () => {
    const qs = [...ask(word(1, '朝'), three), ...ask(word(2, '朝日'), three), ...['昼', '夜', '月', '火'].flatMap((c, i) => ask(word(3 + i, c), three))];
    for (const seed of SEEDS) {
      const spread = spreadQuestions(qs, seeded(seed));
      expect(closest(spread)).toBeGreaterThanOrEqual(SAME_WORD_GAP);
      expect(spread.some((q, i) => i > 0 && q.kanji.includes('朝') && spread[i - 1].kanji.includes('朝'))).toBe(false);
    }
  });

  it('gives up kanji apart before a word’s gap', () => {
    // Four words, two with 朝: only 3 others fit between a word's questions, and then 朝 and 朝日 must sit together.
    const qs = [...ask(word(1, '朝'), three), ...ask(word(2, '朝日'), three), ...ask(word(3, '昼'), ['reading', 'writing']), ...ask(word(4, '夜'), ['reading', 'writing'])];
    for (const seed of SEEDS) expect(closest(spreadQuestions(qs, seeded(seed)))).toBe(spreadGap([3, 3, 2, 2]));
  });

  it('asks a word written first, then among look-alikes, then read', () => {
    const qs = [word(1, '朝'), word(2, '昼'), word(3, '夜')].flatMap((w) => ask(w, ['reading', 'lookalike', 'writing']));
    for (const seed of SEEDS.slice(0, 20)) {
      const spread = spreadQuestions(qs, seeded(seed));
      for (const id of [1, 2, 3]) expect(spread.filter((q) => 'word' in q && q.word.id === id).map((q) => q.kind)).toEqual(['writing', 'lookalike', 'reading']);
    }
  });

  it('is quick for a whole test', () => {
    // 120 words of 40 kanji, three questions each.
    const qs = Array.from({ length: 120 }, (_, id) => ask(word(id, String.fromCodePoint(0x4e00 + (id % 40), 0x4e00 + ((id * 7) % 40))), three)).flat();
    const started = Date.now();
    expect(closest(spreadQuestions(qs, seeded(1)))).toBeGreaterThanOrEqual(SAME_WORD_GAP);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('brings a miss back away from the same word’s other questions, at the end of a go too', () => {
    const [aw, al] = ask(word(1, '朝'), ['writing', 'lookalike']);
    const others = [2, 3, 4, 5, 6].map((id) => ask(word(id, '夜'), ['writing'])[0]);
    const b = ask(word(20, '昼'), ['writing'])[0];
    // Missed at 0; retryAt would put it right before its look-alike at 6.
    expect(retryPlace([aw, ...others, al, b], 0, aw)).toBe(8);
    expect(retryPlace([aw, ...others, b], 0, aw)).toBe(6);
    // Its look-alike last: not after it, but the latest spot before.
    expect(retryPlace([aw, ...others.slice(0, 3), al], 0, aw)).toBe(3);
  });
});
