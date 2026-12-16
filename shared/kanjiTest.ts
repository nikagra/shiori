import { normalizeKana } from './kana';
import { kanjiCharacters, readingParts, type Ruby } from './furigana';
import { shuffle, type Random } from './pageSession';

// Kanji test practice (Mikita, 2–3 Dec 2026): the N4 kanji test asks about
// words. Part 1 shows a word in kanji and asks its reading, part 2 gives the
// reading and asks for the kanji; the class also practises picking the right
// kanji among look-alikes. Questions come from your words that use a test
// kanji you're learning now, plus one meaning question per kanji. Nothing
// goes to FSRS: misses come back after MISS_GAP others until you get them
// right, and each question keeps a count of misses for "weakest first".

export type QuestionKind = 'reading' | 'writing' | 'lookalike' | 'meaning';
export const QUESTION_KINDS: readonly QuestionKind[] = ['reading', 'writing', 'lookalike', 'meaning'];

export const KIND_LABELS: Record<QuestionKind, string> = {
  reading: 'Reading',
  writing: 'Writing',
  lookalike: 'Look-alikes',
  meaning: 'Meaning',
};

/** A word of yours as a test question uses it. */
export interface TestWord {
  id: number;
  kanji: string;
  kana: string;
  coreMeaning: string;
  /** The dictionary's reading per kanji, when it spells this word. */
  furigana: Ruby[] | null;
  /** The course's lessons it's linked to (none: it's asked by its kanji). */
  lessons?: number[];
}

/** A word of yours, with its course lessons, as questions use it. */
export const toTestWord = (w: { id: number; kanji: string | null; kana: string; coreMeaning: string; furigana: Ruby[] | null; lessons?: number[] }): TestWord => ({
  id: w.id,
  kanji: w.kanji ?? '',
  kana: w.kana,
  coreMeaning: w.coreMeaning,
  furigana: w.furigana,
  lessons: w.lessons,
});

/** A test kanji with what its questions need. */
export interface TestKanji {
  literal: string;
  /** The lesson's id. */
  lesson: number;
  meanings: string[];
  readings: string[];
  /** Kanji drawn with the same parts, most alike first (the look-alike choices). */
  similar: string[];
}

export type Question =
  | { key: string; kind: 'reading' | 'writing'; word: TestWord; kanji: string[] }
  | { key: string; kind: 'lookalike'; word: TestWord; kanji: string[]; target: string; choices: string[] }
  | { key: string; kind: 'meaning'; kanji: string[] };

/** Misses and rights so far, by question key. */
export type QuestionStats = Record<string, { misses: number; rights: number }>;

/** Where questions come from, and when the test is (settings 'kanji_test'). */
export interface KanjiTestSettings {
  /** The kanji course practised: by default the first. */
  courseId: number | null;
  /** The list whose words are the questions: the course's; before courses, the first with "kanji" in its name. */
  listId: number | null;
  /** "2026-12-16", or null. */
  date: string | null;
}

export interface KanjiTestLesson {
  /** The lesson's id. */
  lesson: number;
  /** "1", "1-1". */
  label: string;
  theme: string;
  kanji: (TestKanji & { later: boolean })[];
}

/** GET /api/kanji-test: everything the kanji test screen needs. */
export interface KanjiTestData {
  settings: KanjiTestSettings;
  courses: { id: number; name: string }[];
  lessons: KanjiTestLesson[];
  words: TestWord[];
  stats: QuestionStats;
}

/** Question keys: reading:12, writing:12, lookalike:12, meaning:構. */
export const questionKey = (kind: QuestionKind, id: number | string) => `${kind}:${id}`;

const KEY = /^(reading|writing|lookalike|meaning):(.+)$/;
/** Whether `key` names a question (worker input check). */
export const isQuestionKey = (key: unknown): key is string => typeof key === 'string' && key.length <= 40 && KEY.test(key);

/** The test kanji a word is written with, in word order. */
export const wordTestKanji = (word: Pick<TestWord, 'kanji'>, testKanji: ReadonlySet<string>) => [...new Set([...word.kanji].filter((c) => testKanji.has(c)))];

/**
 * Up to `n` kanji that look like `target`: they share the most parts with it,
 * then are closest in strokes. A kanji sharing no part isn't alike.
 */
export function similarKanji(
  target: { literal: string; parts?: string[]; strokes: number },
  pool: readonly { literal: string; parts?: string[]; strokes: number }[],
  n = 3,
): string[] {
  const parts = new Set(target.parts ?? []);
  if (parts.size === 0) return [];
  return pool
    .filter((k) => k.literal !== target.literal)
    .map((k) => ({ k, shared: (k.parts ?? []).filter((p) => parts.has(p)).length }))
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared || Math.abs(a.k.strokes - target.strokes) - Math.abs(b.k.strokes - target.strokes) || a.k.literal.localeCompare(b.k.literal))
    .slice(0, n)
    .map(({ k }) => k.literal);
}

/**
 * The words to ask about when these lessons are picked: a word linked to a
 * lesson comes with its lesson (Mikita, 8 Dec: lessons with their own words);
 * any other is asked by its kanji, as before lessons had words.
 */
export const wordsForLessons = (words: readonly TestWord[], picked: ReadonlySet<number>) =>
  words.filter((w) => !w.lessons?.length || w.lessons.some((l) => picked.has(l)));

/** A lesson's words written with any of these kanji: its linked words, and the course list's words linked to no lesson. */
export const lessonWordsWith = (words: readonly TestWord[], lessonId: number, kanji: readonly string[]) =>
  wordsForLessons(words, new Set([lessonId])).filter((w) => kanji.some((k) => w.kanji.includes(k)));

/**
 * The questions for the kanji asked about now: each word using one of them
 * gives a reading, a writing and (when one of its kanji has look-alikes) a
 * look-alike question; each kanji gives a meaning question.
 */
export function testQuestions(words: readonly TestWord[], kanji: readonly TestKanji[], kinds: ReadonlySet<QuestionKind>, random: Random): Question[] {
  const byLiteral = new Map(kanji.map((k) => [k.literal, k]));
  const asked = new Set(byLiteral.keys());
  const out: Question[] = [];
  for (const word of words) {
    const used = wordTestKanji(word, asked);
    if (used.length === 0) continue;
    if (kinds.has('reading')) out.push({ key: questionKey('reading', word.id), kind: 'reading', word, kanji: used });
    if (kinds.has('writing')) out.push({ key: questionKey('writing', word.id), kind: 'writing', word, kanji: used });
    const target = kinds.has('lookalike') ? used.find((c) => byLiteral.get(c)!.similar.length > 0) : undefined;
    if (target) {
      const swaps = byLiteral.get(target)!.similar.map((s) => word.kanji.split(target).join(s));
      out.push({ key: questionKey('lookalike', word.id), kind: 'lookalike', word, kanji: used, target, choices: shuffle([word.kanji, ...swaps], random) });
    }
  }
  if (kinds.has('meaning')) for (const k of kanji) out.push({ key: questionKey('meaning', k.literal), kind: 'meaning', kanji: [k.literal] });
  return out;
}

/** Shuffled, or the ones missed most (for their rights) first. */
export function orderQuestions(questions: Question[], order: 'shuffled' | 'weakest', stats: QuestionStats, random: Random): Question[] {
  const mixed = shuffle(questions, random);
  if (order === 'shuffled') return mixed;
  const weakness = (q: Question) => {
    const s = stats[q.key];
    return s ? s.misses - s.rights : 0;
  };
  return mixed.sort((a, b) => weakness(b) - weakness(a));
}

/** Questions per go to choose from (null: all of them). */
export const GO_SIZES: readonly (number | null)[] = [20, 40, null];

/**
 * The questions of one go (Mikita, 8 Dec: 109 is a lot at once). All of them
 * in `order`; or, with a size, the `size` most in need, missed first, then
 * the ones not answered yet, then the ones you got right, in `order`. So each
 * short go picks up where the last left off.
 */
export function pickGo(questions: Question[], order: 'shuffled' | 'weakest', stats: QuestionStats, size: number | null, random: Random): Question[] {
  if (size === null || size >= questions.length) return orderQuestions(questions, order, stats, random);
  const most = orderQuestions(questions, 'weakest', stats, random).slice(0, size);
  return order === 'weakest' ? most : shuffle(most, random);
}

/** "Test in 13 days", "Test tomorrow", "Test today", or null without a date or once it's past (`now` in local time). */
export function testIn(date: string | null, now: Date): string | null {
  if (!date) return null;
  const days = Math.round((Date.parse(date) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
  if (Number.isNaN(days) || days < 0) return null;
  return days === 0 ? 'Test today' : days === 1 ? 'Test tomorrow' : `Test in ${days} days`;
}

// ---------------------------------------------------------------- reading traps

const DAKUTEN = /[゙゚]/g;
const unvoiced = (s: string) => s.normalize('NFD').replace(DAKUTEN, '').normalize('NFC');
const SMALL: Record<string, string> = { ゃ: 'や', ゅ: 'ゆ', ょ: 'よ', っ: 'つ', ぁ: 'あ', ぃ: 'い', ぅ: 'う', ぇ: 'え', ぉ: 'お' };
const bigKana = (s: string) => [...s].map((c) => SMALL[c] ?? c).join('');
/** Without a small っ: はっぽん and はぽん read alike here. */
const noSokuon = (s: string) => s.replace(/っ/g, '');
/** Without long vowels: じゅうしょ → じゅしょ, とおい → とい, えいが → えが. */
const short = (s: string) => s.replace(/(?<=[おこそとのほもよろごぞどぼぽょ])う|(?<=[うくすつぬふむゆるぐずづぶぷゅ])う|(?<=[えけせてねへめれげぜでべぺ])い|(?<=[おこそとのほもよろごぞどぼぽ])お|ー/g, '');

export type ReadingTrap = 'voicing' | 'small' | 'sokuon' | 'long';

export const TRAP_LABELS: Record<ReadingTrap, string> = {
  voicing: 'the dakuten (か or が, は or ば or ぱ)',
  small: 'small ゃ ゅ ょ (not や ゆ よ)',
  sokuon: 'the small っ',
  long: 'a long vowel (じゅう, not じゅ)',
};

/**
 * Which small detail a wrong reading got wrong, the way the test's choices
 * differ, or [] for a different reading altogether. Several when it takes
 * more than one to explain.
 */
export function readingTraps(expected: string, given: string): ReadingTrap[] {
  const a = normalizeKana(expected);
  const b = normalizeKana(given);
  if (!b || a === b) return [];
  const steps: [ReadingTrap, (s: string) => string][] = [
    ['voicing', unvoiced],
    ['sokuon', noSokuon],
    ['small', bigKana],
    ['long', short],
  ];
  // The fewest details that make the two the same, trying one, then two, then all.
  for (let size = 1; size <= steps.length; size++) {
    for (const combo of combinations(steps, size)) {
      const fold = (s: string) => combo.reduce((t, [, f]) => f(t), s);
      if (fold(a) === fold(b)) return combo.map(([trap]) => trap);
    }
  }
  return [];
}

function combinations<T>(items: T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, i) => combinations(items.slice(i + 1), size - 1).map((rest) => [item, ...rest]));
}

/** A piece of a Writing prompt: kana as is, a kanji you're not asked about with its reading, or a blank to write. */
export interface PromptPart {
  text: string;
  reading?: string;
  blank: boolean;
}

/**
 * The word as a Writing question shows it (Mikita, 3 Dec): the kanji asked
 * about are blanks under their reading, the word's other kanji are written
 * out with theirs, so you know which ones to write (過去 asking 去: 過 with
 * か over it, then a blank under こ). Where the reading can't be split per
 * kanji, the whole run is a blank.
 */
export function writingPrompt(word: Pick<TestWord, 'kanji' | 'kana' | 'furigana'>, asked: readonly string[]): PromptPart[] {
  return readingParts(word.kanji, word.kana, word.furigana).map(({ text, reading }) => ({
    text,
    ...(reading !== undefined && { reading }),
    blank: reading !== undefined && [...text].some((c) => asked.includes(c)),
  }));
}

/**
 * The kanji of a word you should be able to write (Mikita, 3 Dec): the ones
 * asked about, and the others you're meant to know. The test decides for its
 * own kanji (Now: yes, Later: no, whatever the lesson); any other kanji, the
 * kanji you know (Settings › Furigana). So 自動販売機, asking 売, boxes 自, 動
 * and 売 too, and gives 販 and 機 with their reading.
 */
export function kanjiToWrite(
  written: string,
  asked: readonly string[],
  test: ReadonlyMap<string, { later: boolean }>,
  known: ReadonlySet<string>,
): string[] {
  return kanjiCharacters(written).filter((c) => {
    if (asked.includes(c)) return true;
    const place = test.get(c);
    return place ? !place.later : known.has(c);
  });
}
