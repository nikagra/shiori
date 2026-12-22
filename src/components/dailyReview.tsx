import { useEffect, useState } from 'react';
import { api } from '../api';
import { hashFor } from '../nav';
import { plural } from './ui';

// The daily review (Today; Mikita, 17-19 Dec 2026): words, kanji and pairs,
// three kinds of practice one after another behind one button. Each review
// screen takes the kinds still to come (#/review?then=kanji,pairs) and, once
// done, goes on to the next of them with something due.

export type ReviewKind = 'words' | 'kanji' | 'pairs';
/** The kinds that can come after another, in the daily review's order. */
const LATER: readonly ReviewKind[] = ['kanji', 'pairs'];

const PATHS: Record<ReviewKind, string> = { words: 'review', kanji: 'kanji-review', pairs: 'pair-review' };
const NAMES: Record<ReviewKind, (n: number) => string> = {
  words: (n) => plural(n, 'word'),
  kanji: (n) => plural(n, 'kanji', 'kanji'),
  pairs: (n) => plural(n, 'pair'),
};
export const reviewCountText = (kind: ReviewKind, n: number) => NAMES[kind](n);

/** A kind's review, with the kinds to go on to after it. */
export const reviewHref = (kind: ReviewKind, then: readonly ReviewKind[] = []) => hashFor(PATHS[kind], { then: then.join(',') || null });

/** The kinds still to come, from a review's ?then=. */
export const thenParam = (value: string | null): ReviewKind[] => LATER.filter((k) => (value ?? '').split(',').includes(k));

/** A kind's count: undefined while loading, null when left out. */
export type Count = { due: number; introduced: number } | null | undefined;

/**
 * How many are due today: undefined while loading, null when it can't load
 * (only a way in, so the kind is left out) or before any is introduced.
 * Not fetched when not `wanted`.
 */
function useCount(fetch: () => Promise<{ due: number; introduced: number }>, wanted: boolean): Count {
  const [count, setCount] = useState<Count>(wanted ? undefined : null);
  useEffect(() => {
    if (wanted) fetch().then(setCount, () => setCount(null));
    // The fetch is fixed for a screen.
  }, [wanted]);
  return count && count.introduced === 0 ? null : count;
}

/** Kanji due today (#/kanji-review). */
export const useKanjiReviewCount = (wanted = true) => useCount(api.kanjiReviewCount, wanted);
/** Pairs due today (#/pair-review). */
export const usePairReviewCount = (wanted = true) => useCount(api.pairReviewCount, wanted);

/** After one kind of the daily review: on to the next kind still to come with something due, or back to Today. */
export function DailyNext({ then }: { then: readonly ReviewKind[] }) {
  const counts: Record<'kanji' | 'pairs', Count> = {
    kanji: useKanjiReviewCount(then.includes('kanji')),
    pairs: usePairReviewCount(then.includes('pairs')),
  };
  const later = then.filter((k): k is 'kanji' | 'pairs' => k !== 'words');
  // Not "Back to Today" before the counts are in: that would leave the daily review with some still due.
  if (later.some((k) => counts[k] === undefined)) return <p className="muted small">Loading…</p>;
  const at = later.findIndex((k) => (counts[k]?.due ?? 0) > 0);
  if (at < 0)
    return (
      <a className="button" href="#/">
        Back to Today
      </a>
    );
  const kind = later[at];
  return (
    <a className="button button--primary" href={reviewHref(kind, later.slice(at + 1))} data-testid={`review-then-${kind}`}>
      Continue with {reviewCountText(kind, counts[kind]!.due)}
    </a>
  );
}
