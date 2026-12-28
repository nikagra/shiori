import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { retryAt } from '../../shared/pageSession';
import { AGAIN, AgainButton, EASY, GOOD, GradeButtons, HARD, SplitButton, type OtherWay } from './Grades';
import { Progress, SaveStatus, useKeys } from './ui';
import type { GradeIntervals } from '../../shared/study';

// What every review shares, words and kanji alike (and pairs later): a
// session of due items where a miss comes back a few items on as practice,
// a grade that keeps your answer when its save is lost on the way, the same
// keys, and the same buttons around the question. Each review keeps only
// what it asks and how it shows the answer.

/** An item in a session; `retry`: missed earlier today, asked again as practice (nothing is sent). */
export type Retried = { retry?: number };

/**
 * A review session: loads the queue, moves through it, and puts a missed item
 * back a few items on. `graded` counts first answers only: retries are practice.
 */
export function useReviewSession<T extends Retried>(fetchQueue: () => Promise<{ items: T[]; total: number }>) {
  const [items, setItems] = useState<T[] | null>(null);
  const [total, setTotal] = useState(0);
  const [index, setIndex] = useState(0);
  const [graded, setGraded] = useState(0);
  /** Items answered this session, across batches ("Continue with the next 50"), retries included: where the counter stands. */
  const [done, setDone] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // Shown until you turn it off in Settings; a failed load keeps it shown.
  const [showIntervals, setShowIntervals] = useState(true);
  useEffect(() => {
    api.study().then(
      (p) => setShowIntervals(p.showIntervals),
      () => undefined,
    );
  }, []);

  const load = useCallback(() => {
    setItems(null);
    fetchQueue().then(
      (q) => {
        setItems(q.items);
        setTotal(q.total);
        setIndex(0);
      },
      (e: Error) => setError(e.message),
    );
    // The fetch is fixed for a screen.
  }, []);
  useEffect(load, [load]);

  /** The item is done; `again`: this copy of it comes back later in the session. */
  const next = (again?: T) => {
    if (!items) return;
    const item = items[index];
    if (again) {
      const at = retryAt(index, items.length);
      setItems([...items.slice(0, at), { ...again, retry: (item.retry ?? 0) + 1 }, ...items.slice(at)]);
    }
    if (!item.retry) setGraded((g) => g + 1);
    setDone((d) => d + 1);
    setIndex((i) => i + 1);
  };

  // Retries are extra copies of items already here, not more of the queue.
  const left = items ? total - items.filter((i) => !i.retry).length : 0;

  return {
    items,
    item: items?.[index],
    index,
    /** The counter: this item's place in the session ("51 / 100" in a second batch), and how many it holds. */
    position: done,
    total: done + ((items?.length ?? 0) - index),
    /** Items in this batch, retries included. */
    length: items?.length ?? 0,
    /** Due items not loaded yet: "Continue with the next …". */
    left,
    graded,
    error,
    setError,
    showIntervals,
    load,
    next,
  };
}

/**
 * Sends a grade. While it's on its way, `sending`; one lost on the way keeps
 * the answer on screen with an error, and tapping the grade sends it again.
 * One turned down (the card is gone, say) won't go better a second time, so
 * it ends the session with `onRefused`.
 */
export function useSaveGrade(onRefused: (message: string) => void) {
  const [sending, setSending] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const save = async <R,>(send: () => Promise<R>): Promise<{ ok: true; result: R } | { ok: false }> => {
    setSending(true);
    setSaveError(null);
    try {
      return { ok: true, result: await send() };
    } catch (e) {
      if (e instanceof ApiError && e.refused) onRefused(e.message);
      else {
        setSaveError((e as Error).message);
        setSending(false);
      }
      return { ok: false };
    }
  };
  return { sending, saveError, setSaveError, save };
}

/**
 * The keys of a review card: Space or Enter shows the answer; 1 is Don't know
 * before it (on a card you answer in your head; a typed one has its box) and
 * Again after; 2–4 are Hard, Good and Easy. On a retry, 2 is Got it, and 1 is
 * Missed only where Missed shows (a right typed retry offers Got it alone).
 * `revealable`: a card you answer in your head and then show (not a typed one).
 */
export function useReviewKeys(
  {
    answered,
    passed,
    retry,
    revealable,
    onReveal,
    onDontKnow,
    onGrade,
  }: { answered: boolean; passed: boolean; retry: boolean; revealable: boolean; onReveal: () => void; onDontKnow: () => void; onGrade: (rating: number) => void },
  active = true,
) {
  useKeys(
    {
      Space: () => (revealable && !answered ? onReveal() : undefined),
      Enter: () => (revealable && !answered ? onReveal() : undefined),
      // A right typed retry offers only Got it, so 1 does nothing there.
      '1': () => (answered ? (retry && passed && !revealable ? undefined : onGrade(AGAIN)) : revealable ? onDontKnow() : undefined),
      '2': () => (answered && passed ? onGrade(retry ? GOOD : HARD) : undefined),
      '3': () => (answered && passed && !retry ? onGrade(GOOD) : undefined),
      '4': () => (answered && passed && !retry ? onGrade(EASY) : undefined),
    },
    active,
  );
}

/** A review's title with how far along the session is. */
export function ReviewHeader({ title, position, total }: { title: string; position: number; total: number }) {
  return (
    <>
      <div className="row row--between">
        <h1>{title}</h1>
        <span className="muted">
          {position + 1} / {total}
        </span>
      </div>
      <Progress done={position} total={total} />
    </>
  );
}

export function RetryBadge() {
  return (
    <span className="flash__retry" data-testid="retry-badge">
      Again today: practice, not graded
    </span>
  );
}

/**
 * Before the answer: Don't know beside Show answer on a card you answer in
 * your head, or alone and full width under a typed answer's box. A page drill
 * says "Don't know yet".
 */
export function RevealButtons({ onDontKnow, onReveal, dontKnow = 'Don’t know' }: { onDontKnow: () => void; onReveal?: () => void; dontKnow?: string }) {
  if (!onReveal)
    return (
      <button className="button button--again button--wide" onClick={onDontKnow}>
        {dontKnow}
      </button>
    );
  return (
    <div className="grade-row grade-row--two">
      <button className="button button--again" onClick={onDontKnow} title="Shortcut: 1">
        {dontKnow}
      </button>
      <button className="button button--primary" onClick={onReveal} title="Shortcut: Space">
        Show answer
      </button>
    </div>
  );
}

/**
 * After the answer: the grades. A right answer gets Again to Easy; a wrong
 * one only Continue (counted as Again); a retry Got it or Missed, as it's
 * practice. A typed answer marked wrong can be counted as a typo, or in
 * word review as almost right, from the menu beside Continue.
 */
export function ReviewGrades({
  retry,
  passed,
  revealable,
  intervals,
  showIntervals,
  sending,
  saveError,
  capped,
  what,
  onGrade,
  onTypo,
  onAlmost,
}: {
  retry: boolean;
  passed: boolean;
  revealable: boolean;
  intervals: GradeIntervals;
  showIntervals: boolean;
  sending: boolean;
  saveError: string | null;
  capped?: boolean;
  what?: string;
  onGrade: (rating: number) => void;
  /** Offered when a typed answer was marked wrong. */
  onTypo?: () => void;
  /** Offered with onTypo where misses make leeches: an Again that doesn't count towards one. */
  onAlmost?: () => void;
}) {
  const others: OtherWay[] = [
    ...(onTypo ? [{ label: 'It was a typo — count it as correct', onPick: onTypo, testId: 'typo' }] : []),
    ...(onAlmost ? [{ label: 'Almost — Again, but not towards a leech', onPick: onAlmost, testId: 'almost' }] : []),
  ];
  return (
    <div className="stack stack--tight review-grades">
      {retry ? (
        passed && revealable ? (
          <div className="grade-row grade-row--two" data-testid="retry-row">
            <button className="button button--again" onClick={() => onGrade(AGAIN)}>
              Missed
            </button>
            <button className="button button--good" onClick={() => onGrade(GOOD)}>
              Got it
            </button>
          </div>
        ) : (
          <SplitButton
            className={passed ? 'button--good' : 'button--again'}
            label={passed ? 'Got it' : 'Continue'}
            disabled={false}
            onClick={() => onGrade(passed ? GOOD : AGAIN)}
            others={passed ? [] : others}
          />
        )
      ) : passed ? (
        <GradeButtons intervals={intervals} showIntervals={showIntervals} sending={sending} capped={capped} what={what} onGrade={onGrade} />
      ) : (
        <AgainButton intervals={intervals} showIntervals={showIntervals} sending={sending} onAgain={() => onGrade(AGAIN)} others={others} />
      )}
      <SaveStatus sending={sending} error={saveError} />
    </div>
  );
}
