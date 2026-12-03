import { isKanji, N5_KANJI, readingParts, type Ruby } from './furigana';
import { normalizeKana } from './kana';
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
  /** The reading over each part of the written form, when it's known (words.furigana). */
  furigana?: Ruby[] | null;
}

/** A test kanji with what its questions need. */
export interface TestKanji {
  literal: string;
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
  /** The list whose words are the questions: by default the first with "kanji" in its name. */
  listId: number | null;
  /** "2026-12-16", or null. */
  date: string | null;
}

export interface KanjiTestLesson {
  lesson: number;
  theme: string;
  kanji: (TestKanji & { later: boolean })[];
}

/** GET /api/kanji-test: everything the kanji test screen needs. */
export interface KanjiTestData {
  settings: KanjiTestSettings;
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
/** A piece of a word as a question shows it: kana, a kanji given with its reading, or a kanji asked (only its reading shows). */
export type PromptPart = { kind: 'kana'; text: string } | { kind: 'given'; text: string; reading: string } | { kind: 'asked'; text: string; reading: string };

/**
 * The word split into what's asked and what's given (Mikita, 3 Dec: in 過去
 * with only 去 on the test, 過 is shown with its reading, so you write or read
 * only 去). Null when the reading can't be lined up with each kanji, or when
 * every kanji is asked: then the whole word is the question, as before.
 */
export function promptParts(word: Pick<TestWord, 'kanji' | 'kana' | 'furigana'>, asked: readonly string[]): PromptPart[] | null {
  const parts: PromptPart[] = [];
  for (const { text, reading } of readingParts(word.kanji, word.kana, word.furigana)) {
    const chars = [...text];
    if (!chars.some(isKanji)) parts.push({ kind: 'kana', text });
    else if (reading === undefined) return null;
    else parts.push({ kind: chars.some((c) => asked.includes(c)) ? 'asked' : 'given', text, reading });
  }
  return parts.some((p) => p.kind === 'given') && parts.some((p) => p.kind === 'asked') ? parts : null;
}

export const wordTestKanji = (word: Pick<TestWord, 'kanji'>, testKanji: ReadonlySet<string>) => [...new Set([...word.kanji].filter((c) => testKanji.has(c)))];

/**
 * The kanji you should know besides the ones practised now (Mikita, 3 Dec:
 * in 病死 both kanji are asked, in 自動販売機 all but 販 and 機). The test
 * decides for its own kanji: every one you're learning now, in any lesson,
 * is known and one put off for later isn't. For the rest, the N5 kanji are.
 */
export function knownKanji(lessons: readonly KanjiTestLesson[]): Set<string> {
  const known = new Set<string>();
  const test = new Set<string>();
  for (const l of lessons)
    for (const k of l.kanji) {
      test.add(k.literal);
      if (!k.later) known.add(k.literal);
    }
  for (const c of N5_KANJI) if (!test.has(c)) known.add(c);
  return known;
}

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
 * The questions for the kanji asked about now: each word using one of them
 * gives a reading, a writing and (when one of its kanji has look-alikes) a
 * look-alike question; each kanji gives a meaning question. A word's other
 * kanji in `known` are asked with it; the rest are given with their reading.
 */
export function testQuestions(
  words: readonly TestWord[],
  kanji: readonly TestKanji[],
  kinds: ReadonlySet<QuestionKind>,
  random: Random,
  known: ReadonlySet<string> = new Set(),
): Question[] {
  const byLiteral = new Map(kanji.map((k) => [k.literal, k]));
  const now = new Set(byLiteral.keys());
  const out: Question[] = [];
  for (const word of words) {
    const used = wordTestKanji(word, now);
    if (used.length === 0) continue;
    const asked = [...new Set([...word.kanji].filter((c) => now.has(c) || known.has(c)))];
    if (kinds.has('reading')) out.push({ key: questionKey('reading', word.id), kind: 'reading', word, kanji: asked });
    if (kinds.has('writing')) out.push({ key: questionKey('writing', word.id), kind: 'writing', word, kanji: asked });
    const target = kinds.has('lookalike') ? used.find((c) => byLiteral.get(c)!.similar.length > 0) : undefined;
    if (target) {
      const swaps = byLiteral.get(target)!.similar.map((s) => word.kanji.split(target).join(s));
      out.push({ key: questionKey('lookalike', word.id), kind: 'lookalike', word, kanji: asked, target, choices: shuffle([word.kanji, ...swaps], random) });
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
