import { State, type Direction, type Grade, type StoredCard } from '../shared/scheduler';
import { iso } from './db';

// Writing cards and their review log.

export const insertCard = (db: D1Database, wordId: number, direction: Direction, card: StoredCard, now: Date, onlyIf?: { sql: string; bind: unknown[] }) =>
  db
    .prepare(`INSERT INTO cards (word_id, direction, due, state, lapses, fsrs, created_at) SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${onlyIf?.sql ?? '1'}`)
    .bind(wordId, direction, card.due, card.state, card.lapses, JSON.stringify(card), iso(now), ...(onlyIf?.bind ?? []));

/**
 * A graduating card. A word that was on an earlier page (a leech put on a
 * fresh one) already has this card: it starts afresh, keeping its id and so
 * its review history. Only while page ? is still in step 2.
 */
export const graduateCard = (db: D1Database, pageId: number, wordId: number, direction: Direction, card: StoredCard, now: Date) =>
  db
    .prepare(
      `INSERT INTO cards (word_id, direction, due, state, lapses, fsrs, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (word_id, direction) DO UPDATE SET due = excluded.due, state = excluded.state, lapses = excluded.lapses, lapse_base = 0, fsrs = excluded.fsrs
       WHERE (SELECT stage FROM pages WHERE id = ?) = 'shuffled'`,
    )
    .bind(wordId, direction, card.due, card.state, card.lapses, JSON.stringify(card), iso(now), pageId);

/**
 * A review_log row. `card` is the card id, or the direction of a card that is
 * inserted earlier in the same batch, so its id isn't known yet.
 */
export function logReview(
  db: D1Database,
  entry: {
    card: number | Direction;
    wordId: number;
    kind: 'review' | 'triage' | 'graduation';
    rating: Grade;
    stateBefore: State;
    hintUsed?: boolean;
    answer?: string | null;
    correct?: boolean | null;
    durationMs?: number | null;
  },
  now: Date,
  /** Written only while this SQL condition holds, checked inside the batch. */
  onlyIf?: { sql: string; bind: unknown[] },
) {
  const byDirection = typeof entry.card === 'string';
  return db
    .prepare(
      `INSERT INTO review_log (card_id, word_id, kind, rating, state_before, hint_used, answer, correct, duration_ms, reviewed_at)
       SELECT ${byDirection ? '(SELECT id FROM cards WHERE word_id = ? AND direction = ?)' : '?'}, ?, ?, ?, ?, ?, ?, ?, ?, ?
       WHERE ${onlyIf?.sql ?? '1'}`,
    )
    .bind(
      ...(byDirection ? [entry.wordId, entry.card] : [entry.card]),
      entry.wordId,
      entry.kind,
      entry.rating,
      entry.stateBefore,
      entry.hintUsed ? 1 : 0,
      entry.answer ?? null,
      entry.correct === undefined || entry.correct === null ? null : entry.correct ? 1 : 0,
      entry.durationMs ?? null,
      iso(now),
      ...(onlyIf?.bind ?? []),
    );
}

/** True when a graduation batch failed on its first statement: the page had left step 2. */
export const isNotGraduating = (e: unknown) => e instanceof Error && /NOT NULL constraint failed: page_words\.word_id/i.test(e.message);
