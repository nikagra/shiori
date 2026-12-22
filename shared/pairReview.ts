import { batches } from './kanjiCourse';
import { checkReading } from './kana';
import type { Pair, PairKind, PairSide, PairWord } from './pairs';
import type { GradeIntervals } from './study';

// Learning and reviewing pairs (pairs, phase 2; Mikita, 17-19 Dec 2026;
// migration 0016_pair_cards). A set's pairs are learned a small group at a
// time, in the set's order, as a lesson's kanji are in batches: the group
// as a notepad, then a check where you type each pair in its order from its
// meanings. Then FSRS keeps each pair along two sides, as his notepad does
// it, both ways: the pair shown, recall its meanings; its meanings shown,
// type the pair in its order. One side a day, so one answer doesn't give
// the other away (as kanji review keeps writing apart).

export type PairCardSide = 'meaning' | 'pair';
/** In asking order on a tie: seeing the pair comes before producing it. */
export const PAIR_CARD_SIDES: readonly PairCardSide[] = ['meaning', 'pair'];

export const PAIR_SIDE_LABELS: Record<PairCardSide, string> = {
  meaning: 'Its meanings',
  pair: 'The pair',
};

/** New pairs started in review a day, at most. */
export const PAIR_NEW_PER_DAY = 5;
/** Pairs loaded a go. */
export const PAIRS_PER_GO = 30;

/** Kinds with an order, so a pair of them is learned and reviewed as one item (confusable pairs have none). */
export const LEARNED_KINDS: readonly PairKind[] = ['transitivity', 'direction'];
export const isLearned = (p: Pick<Pair, 'kind'>) => LEARNED_KINDS.includes(p.kind);

/** A set's pairs to learn in groups (3s, the last 2-4, as kanji batches), in the set's order. */
export const pairGroups = <P extends Pick<Pair, 'kind'>>(pairs: readonly P[]): P[][] => batches(pairs.filter(isLearned));

/** The first group (1-based) with a pair not introduced yet, or null when every one is. */
export function nextGroup(pairs: readonly Pick<Pair, 'kind' | 'introduced'>[]): number | null {
  const at = pairGroups(pairs).findIndex((g) => g.some((p) => !p.introduced));
  return at < 0 ? null : at + 1;
}

/** A pair typed in its order: each side checked as a word's reading is (kana, or its spelling). */
export interface PairTyped {
  typed: Record<PairSide, string>;
  right: Record<PairSide, boolean>;
  /** Both sides right. */
  correct: boolean;
}

type Spelled = Pick<PairWord, 'kanji' | 'kana'>;

export function checkPair(pair: { first: Spelled; second: Spelled }, typed: Record<PairSide, string>): PairTyped {
  const first = checkReading(typed.first, pair.first);
  const second = checkReading(typed.second, pair.second);
  return {
    typed: { first: first.normalized, second: second.normalized },
    right: { first: first.correct, second: second.correct },
    correct: first.correct && second.correct,
  };
}

// ---------------------------------------------------------------- today's pairs

export interface PairCardRow {
  cardId: number;
  pairId: number;
  side: PairCardSide;
  due: string;
  /** Graded in review at least once (a card starts as graduated from its group's check). */
  reviewed: boolean;
  /** Graded in review this study day. */
  reviewedToday: boolean;
}

/**
 * A pair's side for today: the one already asked today, else the one due
 * first, its meanings on a tie. The other waits for another day.
 */
export function oneSideToday(all: readonly PairCardRow[], due: readonly PairCardRow[]): PairCardRow | null {
  const asked = all.find((c) => c.reviewedToday);
  if (asked) return due.find((c) => c.side === asked.side) ?? null;
  return [...due].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : PAIR_CARD_SIDES.indexOf(a.side) - PAIR_CARD_SIDES.indexOf(b.side)))[0] ?? null;
}

/**
 * Today's cards, one per pair, for the pairs given (in the order they were
 * introduced): pairs already in review first, the longest overdue first;
 * then new ones (no side reviewed yet), up to the day's limit less those
 * started today.
 */
export function pickPairsToday(
  cards: readonly PairCardRow[],
  pairIds: readonly number[],
  opts: { dayEnd: Date; newToday: number; newPerDay?: number },
): PairCardRow[] {
  const end = opts.dayEnd.toISOString();
  const reviews: PairCardRow[] = [];
  const fresh: PairCardRow[] = [];
  for (const id of pairIds) {
    const all = cards.filter((c) => c.pairId === id);
    const card = oneSideToday(
      all,
      all.filter((c) => c.due < end),
    );
    if (!card) continue;
    (all.some((c) => c.reviewed) ? reviews : fresh).push(card);
  }
  reviews.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
  const room = Math.max(0, (opts.newPerDay ?? PAIR_NEW_PER_DAY) - opts.newToday);
  return [...reviews, ...fresh.slice(0, room)];
}

// ---------------------------------------------------------------- the API

/** A pair to review today, and the side asked. */
export interface PairReviewItem {
  pair: Pair;
  cardId: number;
  side: PairCardSide;
  /** As shown, sent back with the grade so a retried answer isn't counted twice. */
  due: string;
  intervals: GradeIntervals;
}

/** GET /api/pair-review: this go's pairs, and how many are due today in all. */
export interface PairReviewQueue {
  items: PairReviewItem[];
  total: number;
}

/** GET /api/pair-review/count: due today, and how many pairs are introduced (0: pairs are left out of the daily review). */
export interface PairReviewCount {
  due: number;
  introduced: number;
}
