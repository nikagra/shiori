import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card, type Grade } from 'ts-fsrs';
import type { GradeIntervals } from './study';

// FSRS scheduling for Shiori.
//
// Short-term (same-day) learning steps are off: same-day practice happens on
// pages, and FSRS only schedules reviews from the next day on.

export type Direction = 'jp_en' | 'en_jp';
export const DIRECTIONS: Direction[] = ['jp_en', 'en_jp'];

export { Rating, State };
export type { Card, Grade };

export const DESIRED_RETENTION = 0.9;

const params = { request_retention: DESIRED_RETENTION, enable_short_term: false };
const scheduler = fsrs(generatorParameters({ ...params, enable_fuzz: true }));
/** The same scheduler without jitter, for showing what each grade would do. */
const previewer = fsrs(generatorParameters({ ...params, enable_fuzz: false }));

/** Serialisable FSRS card, dates as ISO strings. */
export interface StoredCard {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: State;
  last_review: string | null;
}

export function toStored(card: Card): StoredCard {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.toISOString() : null,
  };
}

export function fromStored(s: StoredCard): Card {
  return {
    ...s,
    due: new Date(s.due),
    last_review: s.last_review ? new Date(s.last_review) : undefined,
  };
}

export function newCard(now: Date): StoredCard {
  return toStored(createEmptyCard(now));
}

export function review(card: StoredCard, rating: Grade, now: Date): StoredCard {
  return capYoung(card, toStored(scheduler.next(fromStored(card), now, rating).card), rating, now);
}

const DAY_MS = 86_400_000;

/**
 * Reviews (graduation included) during which a word counts as young. Its
 * next gap after Good is at most double the last one, so a new word comes
 * back after 1, 2, 4 and 8 days before FSRS takes over (Mikita, 30 Oct:
 * multi-day gaps came too soon for words not yet solid). Hard keeps the last
 * gap; Again and Easy are left to FSRS, Easy being the way out for a word
 * you already know. FSRS still learns from each answer; an early review
 * only raises stability less.
 */
export const YOUNG_REVIEWS = 4;

const YOUNG_GROWTH: Partial<Record<Grade, number>> = { [Rating.Hard]: 1, [Rating.Good]: 2 };

export function capYoung(before: StoredCard, after: StoredCard, rating: Grade, now: Date): StoredCard {
  const growth = YOUNG_GROWTH[rating];
  if (growth === undefined || before.state === State.New || !before.last_review || after.reps > YOUNG_REVIEWS) return after;
  // The gap it was given, or the one you actually left if longer: a card due
  // "today" can be reviewed any time of day, so the hours since the last
  // review alone would round the planned 2 days down to 1 or up to 3.
  const last = new Date(before.last_review).getTime();
  const planned = Math.round((new Date(before.due).getTime() - last) / DAY_MS);
  const taken = Math.floor((now.getTime() - last) / DAY_MS);
  const lastGap = Math.max(1, planned, taken);
  const cap = new Date(now.getTime() + growth * lastGap * DAY_MS);
  if (new Date(after.due) <= cap) return after;
  return { ...after, due: cap.toISOString(), scheduled_days: growth * lastGap };
}

/** Days from now until the card is due again after each grade (no jitter). */
export function intervals(card: StoredCard, now: Date): GradeIntervals {
  const preview = previewer.repeat(fromStored(card), now);
  const days = (rating: Grade) => (new Date(capYoung(card, toStored(preview[rating].card), rating, now).due).getTime() - now.getTime()) / DAY_MS;
  return { again: days(Rating.Again), hard: days(Rating.Hard), good: days(Rating.Good), easy: days(Rating.Easy) };
}

/**
 * A word that finished both page passes. It counts as one review now, graded
 * by how step 2 of the drill went (Good when right first time), and the first
 * real check is always the start of the next day: right after a page session
 * recall feels strong for everyone, and a missed word shouldn't come back
 * the same evening.
 */
export function graduate(now: Date, nextDayStart: Date, rating: Grade = Rating.Good): StoredCard {
  const reviewed = review(newCard(now), rating, now);
  reviewed.due = nextDayStart.toISOString();
  return reviewed;
}

/** Rating allowed when the learner peeked at the page grid. */
export function capForHint(rating: Grade, hintUsed: boolean): Grade {
  if (!hintUsed) return rating;
  return rating > Rating.Hard ? Rating.Hard : rating;
}

/** Lapses that make a word a leech, counted since it was last let back in or last had LEECH_RESET_STREAK right answers in a row: it leaves review until you act on it. */
export const LEECH_LAPSES = 4;

/**
 * Right answers in a row (Hard, Good or Easy, no peek at the page) after
 * which a card's lapses count afresh, as when a leech is let back in: a word
 * you keep getting is rooted, so old misses no longer push it towards being
 * a leech (Mikita, 27 Dec, asked for a reset after a few right answers).
 */
export const LEECH_RESET_STREAK = 3;

/** Whether a graded review counts towards LEECH_RESET_STREAK. */
export const keepsStreak = (rating: Grade, hintUsed: boolean) => rating !== Rating.Again && !hintUsed;
