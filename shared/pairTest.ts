import { checkReading, normalizeKana } from './kana';
import { isLearned } from './pairReview';
import { shuffle, type Random } from './pageSession';
import { PAIR_SIDES, sentencesOf, type Pair, type PairSentence, type PairSide, type PairWord } from './pairs';

// A set's test practice in the school test's shape (pairs, phase 2b; Mikita's
// L1・L2 自他動詞 mini test, 19 Dec 2026): five pairs as a table, jidoushi
// left and tadoushi right, a row a pair, each cell one of its sentences with a
// blank and an English hint for the form wanted (決めた for "decided"). The
// column says which verb, so a blank needn't follow が or を. The verb in the
// dictionary form is the right verb in the wrong form: shown, not counted.

/** Rows in a test, as on the school's sheet. */
export const TEST_ROWS = 5;

export interface TestCell {
  side: PairSide;
  sentence: PairSentence;
}

export interface TestRow {
  pair: Pair;
  cells: Record<PairSide, TestCell>;
}

/** A pair can be asked once it has an order and a sentence a side. */
export const testable = (p: Pair) => isLearned(p) && PAIR_SIDES.every((s) => sentencesOf(p, s).length > 0);

const pick = <T,>(list: readonly T[], random: Random) => list[Math.floor(random() * list.length)];

/**
 * Up to five testable pairs, those missed last time first (`missed`: pair
 * ids), each with one of its sentences a side, at random.
 */
export function drawTest(pairs: readonly Pair[], missed: ReadonlySet<number>, random: Random, rows = TEST_ROWS): TestRow[] {
  const ok = pairs.filter(testable);
  const first = shuffle(
    ok.filter((p) => missed.has(p.id)),
    random,
  );
  const rest = shuffle(
    ok.filter((p) => !missed.has(p.id)),
    random,
  );
  return [...first, ...rest].slice(0, rows).map((pair) => ({
    pair,
    cells: {
      first: { side: 'first', sentence: pick(sentencesOf(pair, 'first'), random) },
      second: { side: 'second', sentence: pick(sentencesOf(pair, 'second'), random) },
    },
  }));
}

/**
 * The answer in kana, from the word's kana: the part written as the word is
 * (決め of 決めた, as in 決める) read as the word reads it (きめ), the rest as
 * written (た). An answer that doesn't start as the word is written is taken
 * as kana already.
 */
export function answerKana(word: Pick<PairWord, 'kanji' | 'kana'>, answer: string): string {
  const kanji = word.kanji ?? word.kana;
  let n = 0;
  while (n < kanji.length && n < answer.length && kanji[n] === answer[n]) n++;
  if (n === 0) return answer;
  const ending = kanji.slice(n);
  // The word's kana ends as its spelling does (its okurigana), so the stem's reading is what comes before.
  if (!word.kana.endsWith(ending)) return answer;
  return word.kana.slice(0, word.kana.length - ending.length) + answer.slice(n);
}

export type CellResult = 'right' | 'form' | 'wrong';

/** A typed answer: the form asked (in kana, romaji or as written), the right verb in its dictionary form, or wrong. */
export function checkCell(typed: string, word: Pick<PairWord, 'kanji' | 'kana'>, answer: string): CellResult {
  if (checkReading(typed, { kana: answerKana(word, answer), kanji: answer }).correct) return 'right';
  if (normalizeKana(typed) && checkReading(typed, word).correct) return 'form';
  return 'wrong';
}

/** POST /api/pair-practice: each side's answer. GET gives the pairs whose last answer was a miss. */
export interface PairPracticeResult {
  pairId: number;
  side: PairSide;
  right: boolean;
}
