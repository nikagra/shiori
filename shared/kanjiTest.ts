import { alikeFinder, readingSwaps, type SameReading } from './confusables';
import type { KanjiEntry } from './kanjiEntry';
import { normalizeKana } from './kana';
import { kanjiCharacters, readingParts, type Ruby } from './furigana';
import { retryAt, shuffle, type Random } from './pageSession';
import { inReview } from './study';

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
  /** In review: learned on a page, not a leech. */
  learned?: boolean;
  /** Other words of yours that could be taken for it (neighbourWords): wrong choices among look-alikes. */
  neighbours?: string[];
  /** It with the okurigana cut wrong, where no dictionary accepts that: wrong choices too. */
  misspellings?: string[];
}

/** A word of yours, with its course lessons, as questions use it. */
export const toTestWord = (w: { id: number; kanji: string | null; kana: string; coreMeaning: string; furigana: Ruby[] | null; lessons?: number[]; status?: string; leechAt?: string | null }): TestWord => ({
  id: w.id,
  kanji: w.kanji ?? '',
  kana: w.kana,
  coreMeaning: w.coreMeaning,
  furigana: w.furigana,
  lessons: w.lessons,
  learned: w.status !== undefined && inReview({ status: w.status, leechAt: w.leechAt ?? null }),
});

/** A test kanji with what its questions need. */
export interface TestKanji {
  literal: string;
  /** The lesson's id. */
  lesson: number;
  meanings: string[];
  readings: string[];
  /** Kanji drawn with the same parts, most alike first. */
  similar: string[];
  /** Kanji that read the same, and ones that mean the same: with `similar`, the look-alike choices. */
  sameReading?: SameReading[];
  sameMeaning?: string[];
}

export type Question =
  | { key: string; kind: 'reading' | 'writing'; word: TestWord; kanji: string[] }
  | { key: string; kind: 'lookalike'; word: TestWord; kanji: string[]; target: string; choices: string[] }
  | { key: string; kind: 'meaning'; kanji: string[] };

/** Misses and rights so far, by question key. */
export type QuestionStats = Record<string, { misses: number; rights: number }>;

/** Where questions come from (settings 'kanji_test'). */
export interface KanjiTestSettings {
  /** The kanji course practised: by default the first. */
  courseId: number | null;
  /** The list whose words are the questions: the course's; before courses, the first with "kanji" in its name. */
  listId: number | null;
}

/**
 * A test you prepare for (kanji_tests; phase 3b): a name, a date and the
 * lessons of one course it covers. A lesson test covers one or two lessons,
 * a summary test more: the same thing with a different scope.
 */
export interface KanjiTestPlan {
  id: number;
  courseId: number;
  name: string;
  /** "2026-12-16", or null. */
  date: string | null;
  /** Lesson ids, in the course's order. */
  lessons: number[];
}

/** Longest test name. */
export const MAX_TEST_NAME = 60;

/** What a test is, by its scope. */
export const testScope = (lessons: number) => (lessons <= 2 ? 'Lesson test' : 'Summary test');

/** Tests in order: the dated ones first, by date, then as made. The server lists them so (worker/kanjiTests.ts). */
export const compareTests = (a: Pick<KanjiTestPlan, 'id' | 'date'>, b: Pick<KanjiTestPlan, 'id' | 'date'>) =>
  Number(a.date === null) - Number(b.date === null) || (a.date ?? '').localeCompare(b.date ?? '') || a.id - b.id;

/** The nearest test still to come (today's included), or null: what Home counts down to. */
export function nearestTest<T extends Pick<KanjiTestPlan, 'id' | 'date'>>(tests: readonly T[], now: Date): T | null {
  return tests.filter((t) => testIn(t.date, now) !== null).sort(compareTests)[0] ?? null;
}

export interface KanjiTestLesson {
  /** The lesson's id. */
  lesson: number;
  /** "1", "1-1". */
  label: string;
  theme: string;
  kanji: (TestKanji & { later: boolean; introduced: boolean })[];
}

/** GET /api/kanji-test: everything the kanji test screen needs. */
export interface KanjiTestData {
  settings: KanjiTestSettings;
  courses: { id: number; name: string }[];
  lessons: KanjiTestLesson[];
  words: TestWord[];
  stats: QuestionStats;
  /** The course's tests, by date (`compareTests`). */
  tests: KanjiTestPlan[];
}

/** How ready lessons are for their test: kanji introduced, words learned, questions answered right (more rights than misses). */
export interface LessonReadiness {
  kanji: number;
  introduced: number;
  words: number;
  learned: number;
  questions: number;
  right: number;
}

/**
 * The readiness of one lesson or a test's lessons together, going by their
 * Now kanji and the words that ask about them, each word once, as practice
 * asks them.
 */
export function readiness(lessons: readonly KanjiTestLesson[], words: readonly TestWord[], stats: QuestionStats): LessonReadiness {
  const now = lessons.flatMap((l) => l.kanji.filter((k) => !k.later));
  const mine = wordsForLessons(words, new Set(lessons.map((l) => l.lesson))).filter((w) => now.some((k) => w.kanji.includes(k.literal)));
  // The keys don't depend on the shuffle.
  const keys = testQuestions(mine, now, new Set(QUESTION_KINDS), () => 0.5).map((q) => q.key);
  return {
    kanji: now.length,
    introduced: now.filter((k) => k.introduced).length,
    words: mine.length,
    learned: mine.filter((w) => w.learned).length,
    questions: keys.length,
    right: keys.filter((k) => (stats[k]?.rights ?? 0) > (stats[k]?.misses ?? 0)).length,
  };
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

/** For each kanji asked about, the kanji of `pool` that could be taken for it: what a TestKanji needs for look-alike questions. */
export function lookalikeFinder(pool: readonly KanjiEntry[]): (entry: KanjiEntry | undefined | null) => Pick<TestKanji, 'similar' | 'sameReading' | 'sameMeaning'> {
  const alike = alikeFinder(pool);
  return (entry) => (entry ? { similar: similarKanji(entry, pool), ...alike(entry) } : { similar: [], sameReading: [], sameMeaning: [] });
}

/** Wrong spellings offered with the right one. */
const WRONG_CHOICES = 3;

/**
 * Up to three wrong spellings of a word, asked about its kanji `target`, one
 * of each kind in turn: another word of yours, its okurigana cut wrong, a
 * kanji swapped for one that reads the same, one that means the same, and,
 * where those leave room, one drawn alike. A kanji that both reads and
 * means the same is left out: it's likely another way to write the word
 * (降りる, 下りる).
 */
function wrongSpellings(word: TestWord, target: TestKanji, random: Random): string[] {
  // A kanji the word already has gives itself away (場所: 所所).
  const swap = (kanji: readonly string[]) => kanji.filter((k) => !word.kanji.includes(k)).map((k) => word.kanji.split(target.literal).join(k));
  const reading = readingSwaps(word, target, target.sameReading ?? []);
  const meaning = target.sameMeaning ?? [];
  const groups = [
    word.neighbours ?? [],
    word.misspellings ?? [],
    swap(reading.filter((k) => !meaning.includes(k))),
    swap(meaning.filter((k) => !reading.includes(k))),
    swap(target.similar),
  ].map((g) => shuffle(g, random));
  const picked = new Set<string>();
  for (let round = 0; groups.some((g) => round < g.length); round++) {
    for (const g of groups) if (picked.size < WRONG_CHOICES && g[round] !== undefined && g[round] !== word.kanji) picked.add(g[round]);
  }
  return [...picked];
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
 * gives a reading, a writing and (when there is something to take it for) a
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
    if (!kinds.has('lookalike')) continue;
    // The first of its kanji with a swap of its own; with none, the word's own wrong spellings alone.
    const swapped = (c: string) => wrongSpellings({ ...word, neighbours: [], misspellings: [] }, byLiteral.get(c)!, random).length > 0;
    const target = used.find(swapped) ?? used[0];
    const wrong = wrongSpellings(word, byLiteral.get(target)!, random);
    if (wrong.length) out.push({ key: questionKey('lookalike', word.id), kind: 'lookalike', word, kanji: used, target, choices: shuffle([word.kanji, ...wrong], random) });
  }
  if (kinds.has('meaning')) for (const k of kanji) out.push({ key: questionKey('meaning', k.literal), kind: 'meaning', kanji: [k.literal] });
  return out;
}

// ---------------------------------------------------------------- spacing

/**
 * Other questions wanted between two about the same word (Mikita, 1 Jan
 * 2027: writing a word, then its look-alikes right after, asks nothing the
 * second time). Fewer only when the words can't be spread that far
 * (spreadGap).
 */
export const SAME_WORD_GAP = 4;

/**
 * The order one word's questions are asked in. Each gives the others away
 * a little: the writing and look-alike prompts show the word's kana, the
 * reading prompt its kanji, and every answer the whole word. So the
 * hardest comes first while nothing has shown it: writing the word from
 * its kana, then picking it among look-alikes, then reading it.
 */
const KIND_ORDER: Record<QuestionKind, number> = { writing: 0, lookalike: 1, reading: 2, meaning: 3 };

/** What a question is about: its word, or a meaning question's kanji. */
export const questionTopic = (q: Question) => ('word' in q ? `word:${q.word.id}` : `kanji:${q.kanji[0]}`);
const sharesKanji = (a: Question, b: Question | undefined) => b !== undefined && a.kanji.some((c) => b.kanji.includes(c));

/**
 * The widest gap, up to SAME_WORD_GAP, that questions in these counts per
 * word can all keep: the words with the most questions need (most - 1)
 * gaps of it, plus one slot each.
 */
export function spreadGap(counts: readonly number[]): number {
  const total = counts.reduce((a, b) => a + b, 0);
  const most = Math.max(0, ...counts);
  const withMost = counts.filter((c) => c === most).length;
  let gap = Math.min(SAME_WORD_GAP, counts.length - 1);
  while (gap > 0 && (most - 1) * (gap + 1) + withMost > total) gap--;
  return Math.max(0, gap);
}

/** Questions left per word, where each was last asked, and the last question asked. */
interface SpreadState {
  left: number[];
  lastAt: number[];
  at: number;
  previous: Question | undefined;
}

/**
 * Puts one word's questions in order, keeping them `gap` apart. A pick is
 * a rested word (none of its questions in the last `gap`); the plain pick
 * is the one with the most questions left (so none is left bunched at the
 * end), then one not sharing a kanji with the question before, then the
 * one waiting longest.
 */
class Spreader {
  constructor(
    private readonly topics: Question[][],
    private readonly gap: number,
  ) {}

  next(s: SpreadState, i: number): Question {
    return this.topics[i][this.topics[i].length - s.left[i]];
  }

  rested(s: SpreadState, i: number): boolean {
    return s.left[i] > 0 && s.at - s.lastAt[i] > this.gap;
  }

  apart(s: SpreadState, i: number): boolean {
    return !sharesKanji(this.next(s, i), s.previous);
  }

  picked(s: SpreadState, i: number): SpreadState {
    const next = { left: s.left.slice(), lastAt: s.lastAt.slice(), at: s.at + 1, previous: this.next(s, i) };
    next.left[i]--;
    next.lastAt[i] = s.at;
    return next;
  }

  plainPick(s: SpreadState): number | null {
    let best: number | null = null;
    for (let i = 0; i < s.left.length; i++) {
      if (!this.rested(s, i)) continue;
      if (best === null) best = i;
      else if (s.left[i] !== s.left[best]) best = s.left[i] > s.left[best] ? i : best;
      else if (this.apart(s, i) !== this.apart(s, best)) best = this.apart(s, i) ? i : best;
      else if (s.lastAt[i] < s.lastAt[best]) best = i;
    }
    return best;
  }

  /**
   * Neighbours sharing a kanji if plain picks go on from here; Infinity
   * when they can't keep every gap, or once there are `limit` of them.
   */
  cost(s: SpreadState, limit = Infinity): number {
    let t = s;
    let cost = 0;
    for (let n = t.left.reduce((a, b) => a + b, 0); n > 0; n--) {
      const i = this.plainPick(t);
      if (i === null) return Infinity;
      if (!this.apart(t, i) && ++cost >= limit) return Infinity;
      t = this.picked(t, i);
    }
    return cost;
  }
}

/** Words tried at each step, beside the plain pick. */
const SPREAD_TRIES = 4;

/**
 * The questions shuffled so that those about one word are spread out: at
 * least spreadGap others between them (SAME_WORD_GAP when there are words
 * enough), each word asked writing, look-alikes, reading. Of a few random
 * words and the plain pick, the one that keeps every gap with the fewest
 * neighbours sharing a kanji from there on, since an answer shows all of a
 * word's kanji with their readings. A word's gap comes first: two words
 * sharing a kanji sit together when only that keeps the gaps.
 */
export function spreadQuestions(questions: readonly Question[], random: Random): Question[] {
  const byTopic = new Map<string, Question[]>();
  for (const q of shuffle([...questions], random)) byTopic.set(questionTopic(q), [...(byTopic.get(questionTopic(q)) ?? []), q]);
  const topics = [...byTopic.values()].map((qs) => qs.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]));
  const spreader = new Spreader(topics, spreadGap(topics.map((qs) => qs.length)));
  let state: SpreadState = { left: topics.map((qs) => qs.length), lastAt: topics.map(() => -Infinity), at: 0, previous: undefined };
  const out: Question[] = [];
  while (out.length < questions.length) {
    const ready = shuffle(topics.map((_, i) => i).filter((i) => spreader.rested(state, i)), random);
    const plain = spreader.plainPick(state);
    const tries = [...ready.filter((i) => spreader.apart(state, i)).slice(0, SPREAD_TRIES), ...(plain === null ? [] : [plain])];
    let pick = plain ?? state.left.findIndex((n) => n > 0);
    let best = Infinity;
    for (const i of tries) {
      const here = spreader.apart(state, i) ? 0 : 1;
      const cost = here + spreader.cost(spreader.picked(state, i), best - here);
      if (cost < best) [pick, best] = [i, cost];
      if (cost === 0) break;
    }
    out.push(spreader.next(state, pick));
    state = spreader.picked(state, pick);
  }
  return out;
}

/**
 * Where a question missed at `index` comes back: retryAt, or later while a
 * question about the same word is next to it there; if no later spot fits,
 * the latest earlier one that does (as the page drill does).
 */
export function retryPlace(queue: readonly Question[], index: number, missed: Question): number {
  const topic = questionTopic(missed);
  const same = (i: number) => i > index && i < queue.length && questionTopic(queue[i]) === topic;
  const fits = (at: number) => !same(at - 1) && !same(at);
  const start = retryAt(index, queue.length);
  for (let at = start; at <= queue.length; at++) if (fits(at)) return at;
  for (let at = start - 1; at > index + 1; at--) if (fits(at)) return at;
  return start;
}

/** Spread out (spreadQuestions), or the ones missed most (for their rights) first, ties in the spread order. */
export function orderQuestions(questions: Question[], order: 'shuffled' | 'weakest', stats: QuestionStats, random: Random): Question[] {
  const mixed = spreadQuestions(questions, random);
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
  return order === 'weakest' ? most : spreadQuestions(most, random);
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

/** "8 of 10 kanji introduced · 5 of 12 words learned · 20 of 30 questions right". */
export const readinessText = (r: LessonReadiness) =>
  [`${r.introduced} of ${r.kanji} kanji introduced`, r.words ? `${r.learned} of ${r.words} ${r.words === 1 ? 'word' : 'words'} learned` : null, r.questions ? `${r.right} of ${r.questions} ${r.questions === 1 ? 'question' : 'questions'} right` : null].filter(Boolean).join(' · ');
