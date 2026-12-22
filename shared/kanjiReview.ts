import { normalizeKana } from './kana';
import { kunReading, type KanjiEntry } from './kanjiEntry';
import type { TestWord } from './kanjiTest';
import type { GradeIntervals } from './study';

// Kanji review (kanji learning path, phase 3; Mikita, 8 Dec 2026). An
// introduced kanji is kept alive by FSRS along four separate sides, as
// Renshuu does: its meaning, its on readings, its kun readings, and writing
// it with the right stroke order. Each side is its own card with its own
// schedule, so a kanji whose meaning is solid but whose kun reading slips
// comes back only for the kun reading. The sides of one kanji due on the
// same day are asked together, one kanji at a time, each graded on its own.
// The readings asked are the ones your lesson words use (per-kanji
// furigana, or the kana of a word without them), unless you switched one on
// or off by hand on the kanji's page.
// No FSRS import here: the client bundle uses it.

export type KanjiVector = 'writing' | 'meaning' | 'on' | 'kun';

/**
 * A kanji's sides in the order they're asked: writing first, while the
 * kanji is still hidden; then it shows, for its meaning and readings.
 */
export const KANJI_VECTORS: readonly KanjiVector[] = ['writing', 'meaning', 'on', 'kun'];

export const VECTOR_LABELS: Record<KanjiVector, string> = {
  writing: 'Writing',
  meaning: 'Meaning',
  on: 'On reading',
  kun: 'Kun reading',
};

/**
 * New kanji a day that start review (all their sides at once). A side added
 * later to a kanji already in review (a new word brought a new reading)
 * doesn't count: it comes with the kanji's next review, or on its own.
 */
export const KANJI_NEW_PER_DAY = 10;

/** Kanji in one go of review; Continue loads the next. */
export const KANJI_PER_GO = 30;

/** The readings of a kanji that review asks, on and kun, in the dictionary's order. */
export interface AskedReadings {
  on: string[];
  kun: string[];
}

/**
 * The readings to ask: those your lesson words use (`used`, as
 * usedReadings finds them), with any you switched on or off by hand
 * (`byHand`) winning over the words.
 */
export function askedReadings(entry: Pick<KanjiEntry, 'on' | 'kun'>, used: readonly string[], byHand: ReadonlyMap<string, boolean>): AskedReadings {
  const asked = (r: string) => byHand.get(r) ?? used.includes(r);
  return { on: entry.on.filter(asked), kun: entry.kun.filter(asked) };
}

/** The kinds of side a kanji is asked: meaning and writing always, on and kun while it has a reading of that kind to ask. */
export const vectorsOf = (readings: AskedReadings): KanjiVector[] =>
  KANJI_VECTORS.filter((v) => (v === 'on' ? readings.on.length > 0 : v === 'kun' ? readings.kun.length > 0 : true));

/**
 * A side of a kanji, its own card: meaning, writing, or one reading
 * (Mikita, 21 Dec: a reading is asked inside one of your words, so each
 * reading keeps its own schedule). `reading` names it: an on reading
 * (メイ), or a kun reading's stem (ほそ, for ほそ.い and ほそ.る), '' for
 * meaning and writing; `readings` are KANJIDIC's readings it covers.
 */
export interface KanjiSide {
  vector: KanjiVector;
  reading: string;
  readings: string[];
}

/** A side's key, as cards are told apart: 'on:メイ', 'meaning:'. */
export const sideKey = (s: { vector: KanjiVector; reading: string }) => `${s.vector}:${s.reading}`;

/** A kanji's sides, in asking order: writing, meaning, each on reading, each kun stem (a side that goes away keeps its card, unasked). */
export function sidesOf(readings: AskedReadings): KanjiSide[] {
  return vectorsOf(readings).flatMap((vector): KanjiSide[] =>
    vector === 'on'
      ? readings.on.map((r) => ({ vector, reading: r, readings: [r] }))
      : vector === 'kun'
        ? kunBoxes(readings.kun).map((b) => ({ vector, reading: b.stem, readings: b.readings }))
        : [{ vector, reading: '', readings: [] }],
  );
}

/**
 * The word a reading is asked in: one of your words that reads the kanji
 * so (`readsAs` tells which readings a word uses), a different one each
 * `turn` (the card's reviews so far) where there are several; null when
 * none does (a reading switched on by hand), and the reading is asked bare.
 * Words you know (`learned`: in review, not a leech; learned on a page or
 * known in the check) come first, the others only while none of those
 * reads it so (Mikita, 22 Dec: pages are where words are learned, but a
 * reading shouldn't wait on them).
 */
export function wordFor<W>(side: KanjiSide, words: readonly W[], readsAs: (w: W) => readonly string[], turn: number, learned: (w: W) => boolean = () => true): W | null {
  const reads = words.filter((w) => readsAs(w).some((r) => side.readings.includes(r)));
  const known = reads.filter(learned);
  const fit = known.length ? known : reads;
  return fit.length ? fit[((turn % fit.length) + fit.length) % fit.length] : null;
}

/** A kun reading as its answer box shows it: what you type (あか), and the okurigana given after the kanji (るい, for 明るい). */
export function kunParts(reading: string): { stem: string; okurigana: string } {
  const [stem, okurigana = ''] = reading.replace(/^-|-$/g, '').split('.');
  return { stem, okurigana };
}

export interface ReadingAnswer {
  typed: string;
  /** The reading it was taken as, or null: none of the readings asked. */
  reading: string | null;
}

/**
 * The boxes for a kanji's kun readings: one per stem, its okurigana being
 * the word's ending, not a reading of its own (Mikita, 18 Dec: 細 is ほそ
 * and こま, not ほそ.い, ほそ.る, こま.か and こま.かい). A box shows its
 * ending (明＿るい) when it has one; several endings, none.
 */
export function kunBoxes(readings: readonly string[]): { stem: string; okurigana: string; readings: string[] }[] {
  const boxes: { stem: string; okurigana: string; readings: string[] }[] = [];
  for (const r of readings) {
    const { stem, okurigana } = kunParts(r);
    const box = boxes.find((b) => normalizeKana(b.stem) === normalizeKana(stem));
    if (!box) boxes.push({ stem, okurigana, readings: [r] });
    else {
      box.readings.push(r);
      if (box.okurigana !== okurigana) box.okurigana = '';
    }
  }
  return boxes;
}

/** The boxes asked for these readings: a box per on reading, a box per kun stem (kunBoxes). */
export const readingBoxes = (readings: readonly string[], kind: 'on' | 'kun'): { okurigana: string; readings: string[] }[] =>
  kind === 'kun' ? kunBoxes(readings) : readings.map((r) => ({ okurigana: '', readings: [r] }));

/**
 * Typed readings checked against the readings asked, a box each
 * (readingBoxes). An on reading is typed in kana (hiragana is fine for
 * コウ), in any box. A kun reading is typed as its stem (あか for あか.るい)
 * or a whole word (あかるい; ほそい or ほそる for 細's ほそ), in a box
 * showing the same ending (明＿るい): boxes with the same ending take their
 * readings in any order. Right when every box asked was typed. `reading`
 * is the box's first reading.
 */
export function checkReadings(typed: readonly string[], readings: readonly string[], kind: 'on' | 'kun'): { answers: ReadingAnswer[]; right: boolean } {
  const boxes = readingBoxes(readings, kind);
  const whole = (b: (typeof boxes)[number], t: string) => b.readings.some((r) => normalizeKana(kunReading(r)) === t);
  const stem = (b: (typeof boxes)[number], t: string) => b.readings.some((r) => normalizeKana(kind === 'on' ? r : kunParts(r).stem) === t);
  const answers: ReadingAnswer[] = typed.map((t) => ({ typed: normalizeKana(t), reading: null }));
  const left = new Set(boxes);
  // Whole readings first, so あげる takes あ.げる before a bare あ could.
  for (const match of [whole, stem]) {
    answers.forEach((a, i) => {
      if (a.reading !== null || !a.typed) return;
      const shows = boxes[i]?.okurigana ?? '';
      const b = [...left].find((x) => x.okurigana === shows && match(x, a.typed));
      if (b !== undefined) {
        a.reading = b.readings[0];
        left.delete(b);
      }
    });
  }
  return { answers, right: left.size === 0 && answers.every((a) => a.reading !== null) };
}

// ---------------------------------------------------------------- today's kanji

export interface KanjiCardRow {
  cardId: number;
  literal: string;
  vector: KanjiVector;
  /** The reading an on or kun card asks (KanjiSide.reading); '' for meaning, writing and the old on and kun cards. */
  reading: string;
  due: string;
  /** Graded in review at least once (a card starts as graduated from its batch, so its FSRS state says nothing here). */
  reviewed: boolean;
  /** Graded in review this study day. */
  reviewedToday?: boolean;
}

/**
 * A kanji's due sides for one day: writing, or the others (meaning, on,
 * kun), never both (Mikita, 16 Dec): writing's prompt gives away a reading
 * or meaning, and seeing the kanji gives away writing it. Whichever was
 * asked today stays today's; else the one due first, the others on a tie
 * (you see the kanji before you write it). The rest wait for a later day.
 */
export function oneKindToday<C extends KanjiCardRow>(all: readonly C[], due: readonly C[]): C[] {
  const writing = due.filter((c) => c.vector === 'writing');
  const others = due.filter((c) => c.vector !== 'writing');
  if (all.some((c) => c.reviewedToday && c.vector === 'writing')) return writing;
  if (all.some((c) => c.reviewedToday && c.vector !== 'writing')) return others;
  if (!writing.length || !others.length) return [...due];
  const first = (cs: readonly C[]) => cs.map((c) => c.due).sort()[0];
  return first(writing) < first(others) ? writing : others;
}

/**
 * Today's kanji, each with its sides to ask, in asking order. A side is
 * asked when its card is due before the day ends and the kanji still has
 * it (`sides`), and writing on a day of its own (`oneKindToday`). Kanji
 * already in review come first, the longest overdue first; then new kanji
 * (no side reviewed yet), in the order given, up to the day's limit less
 * those started today.
 */
export function pickToday(
  cards: readonly KanjiCardRow[],
  sides: ReadonlyMap<string, readonly string[]>,
  opts: { dayEnd: Date; newToday: number; newPerDay?: number },
): { literal: string; cards: KanjiCardRow[] }[] {
  const end = opts.dayEnd.toISOString();
  const byKanji = new Map<string, KanjiCardRow[]>();
  for (const c of cards) {
    if (!sides.get(c.literal)?.includes(sideKey(c))) continue;
    byKanji.set(c.literal, [...(byKanji.get(c.literal) ?? []), c]);
  }
  const reviews: { literal: string; cards: KanjiCardRow[]; first: string }[] = [];
  const fresh: { literal: string; cards: KanjiCardRow[] }[] = [];
  // In the order the kanji were given (sides' order), so new kanji come as they were introduced.
  for (const literal of sides.keys()) {
    const all = byKanji.get(literal) ?? [];
    const order = sides.get(literal)!;
    const due = oneKindToday(
      all,
      all.filter((c) => c.due < end),
    ).sort((a, b) => order.indexOf(sideKey(a)) - order.indexOf(sideKey(b)));
    if (!due.length) continue;
    if (all.every((c) => !c.reviewed)) fresh.push({ literal, cards: due });
    else reviews.push({ literal, cards: due, first: due.filter((c) => c.reviewed).map((c) => c.due).sort()[0] ?? end });
  }
  reviews.sort((a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : 0));
  const room = Math.max(0, (opts.newPerDay ?? KANJI_NEW_PER_DAY) - opts.newToday);
  return [...reviews.map(({ literal, cards }) => ({ literal, cards })), ...fresh.slice(0, room)];
}

// ---------------------------------------------------------------- the API

export interface KanjiReviewCard {
  cardId: number;
  vector: KanjiVector;
  /** For an on or kun card: the reading asked (KanjiSide.reading), the KANJIDIC readings it covers, and the word it's asked in (null: asked bare). */
  reading: string;
  readings: string[];
  word: TestWord | null;
  /** As shown, sent back with the grade so a retried answer isn't counted twice. */
  due: string;
  /** When the side comes back after each grade, in days, without the jitter. */
  intervals: GradeIntervals;
}

/** A kanji to review today: what its questions and answers need, and its sides due. */
export interface KanjiReviewItem {
  literal: string;
  entry: KanjiEntry;
  hook: string | null;
  readings: AskedReadings;
  /** Your lesson words written with it (a writing question gives one in kana). */
  words: TestWord[];
  cards: KanjiReviewCard[];
}

/** GET /api/kanji-review: this go's kanji, and how many are due today in all. */
export interface KanjiReviewQueue {
  items: KanjiReviewItem[];
  total: number;
}

/** A kanji's review as its page shows it: the readings asked and why, and when each side comes back. */
export interface KanjiReviewInfo {
  introduced: boolean;
  /** The readings your lesson words use. */
  used: string[];
  /** Readings switched on (true) or off (false) by hand. */
  byHand: Record<string, boolean>;
  readings: AskedReadings;
  /** Each side it has, in asking order (due null: its card isn't made yet); none before it's introduced. */
  cards: { vector: KanjiVector; reading: string; due: string | null; reviewed: boolean }[];
}
