import { buildQueue, type QueueCandidate } from '../shared/queue';
import { effectiveWeight, TYPING_CARDS_PER_DAY } from '../shared/lists';
import { capForHint, keepsStreak, LEECH_LAPSES, LEECH_RESET_STREAK, intervals, Rating, review, State, type Direction, type Grade, type StoredCard } from '../shared/scheduler';
import { type WordState as WordStatus } from '../shared/wordSearch';
import type { GradeIntervals } from '../shared/study';
import { logReview } from './cards';
import { AppError, iso, NOT_ARCHIVED, toWord, type Word, type WordRow } from './db';
import { type ListRow, toPace } from './lists';
import { getStudy } from './settings';

// The daily review, its counts, and the words you missed.

export interface QueueItem {
  cardId: number;
  direction: Direction;
  state: State;
  due: string;
  word: Word;
  page: { id: number; number: number; position: number } | null;
  /** When the card comes back after each grade, in days, without the jitter. */
  intervals: GradeIntervals;
}

/**
 * Today's cards in order: every due card, and new cards shared between lists
 * by weight. Also the new cards each list already had today.
 */
export async function todaysQueue(db: D1Database, dayStart: Date, dayEnd: Date): Promise<{ queue: QueueCandidate[]; introduced: Map<number, number> }> {
  const candidates = await db
    .prepare(
      `SELECT c.id AS cardId, c.word_id AS wordId, c.direction, c.state, c.due, w.list_id AS listId
       FROM cards c JOIN words w ON w.id = c.word_id
       WHERE w.status = 'graduated' AND w.leech_at IS NULL AND c.due < ?`,
    )
    .bind(iso(dayEnd))
    .all<QueueCandidate>();
  const reviewed = await db
    .prepare(`SELECT DISTINCT word_id FROM review_log WHERE kind = 'review' AND reviewed_at >= ?`)
    .bind(iso(dayStart))
    .all<{ word_id: number }>();
  const fresh = await db
    .prepare(
      `SELECT IFNULL(w.list_id, 0) AS listId, COUNT(*) AS n FROM review_log r JOIN words w ON w.id = r.word_id
       WHERE r.kind = 'review' AND r.state_before = ? AND r.reviewed_at >= ? GROUP BY IFNULL(w.list_id, 0)`,
    )
    .bind(State.New, iso(dayStart))
    .all<{ listId: number; n: number }>();
  // Focus counts for the whole study day it ends in.
  const lists = await db.prepare('SELECT * FROM lists').all<ListRow>();
  const introduced = new Map(fresh.results.map((r) => [r.listId, r.n]));

  const queue = buildQueue(candidates.results, {
    reviewedToday: new Set(reviewed.results.map((r) => r.word_id)),
    newIntroducedToday: introduced,
    newPerDay: TYPING_CARDS_PER_DAY,
    weights: new Map(lists.results.map((l) => [l.id, effectiveWeight(toPace(l, dayStart))])),
  });
  return { queue, introduced };
}

export async function reviewQueue(
  db: D1Database,
  dayStart: Date,
  dayEnd: Date,
  limit: number,
  now: Date = new Date(),
): Promise<{ items: QueueItem[]; total: number }> {
  const { queue } = await todaysQueue(db, dayStart, dayEnd);

  const picked = queue.slice(0, limit);
  if (picked.length === 0) return { items: [], total: queue.length };
  const wordIds = [...new Set(picked.map((c) => c.wordId))];
  const cards = await db
    .prepare(`SELECT id, fsrs FROM cards WHERE id IN (${picked.map(() => '?').join(', ')})`)
    .bind(...picked.map((c) => c.cardId))
    .all<{ id: number; fsrs: string }>();
  const fsrsById = new Map(cards.results.map((c) => [c.id, JSON.parse(c.fsrs) as StoredCard]));
  const rows = await db
    .prepare(
      `SELECT w.*, pw.page_id, pw.position, p.number AS page_number
       FROM words w
       LEFT JOIN page_words pw ON pw.word_id = w.id
       LEFT JOIN pages p ON p.id = pw.page_id
       WHERE w.id IN (${wordIds.map(() => '?').join(', ')})`,
    )
    .bind(...wordIds)
    .all<WordRow & { page_id: number | null; position: number | null; page_number: number | null }>();
  const byId = new Map(rows.results.map((r) => [r.id, r]));
  const items: QueueItem[] = picked.flatMap((c) => {
    const row = byId.get(c.wordId);
    const card = fsrsById.get(c.cardId);
    if (!row || !card) return [];
    return [
      {
        cardId: c.cardId,
        direction: c.direction,
        state: c.state,
        due: c.due,
        word: toWord(row),
        page: row.page_id === null ? null : { id: row.page_id, number: row.page_number!, position: row.position! },
        intervals: intervals(card, now),
      },
    ];
  });
  return { items, total: queue.length };
}

export interface ReviewInput {
  cardId: number;
  rating: Grade;
  hintUsed: boolean;
  answer: string | null;
  correct: boolean | null;
  durationMs: number | null;
  /** A near miss graded Again: the card comes back as after any Again, but the lapse doesn't count towards a leech. */
  almost?: boolean;
  /** The card's due date when it was shown. Set, it makes a retried answer that already got through change nothing. */
  due?: string | null;
}

/**
 * Grades a card. An Again that brings the card to LEECH_LAPSES lapses since
 * lapse_base makes the word a leech: it leaves review until you act on it
 * (`leech` in the answer). lapse_base moves up to the card's lapses when the
 * word is let back in, and when this answer makes LEECH_RESET_STREAK right
 * ones in a row, and past the lapse of a near miss (`almost`), which so
 * doesn't count.
 */
export async function submitReview(db: D1Database, input: ReviewInput, now: Date): Promise<{ due: string; rating: Grade; leech: boolean }> {
  const row = await db
    .prepare('SELECT id, word_id, due, fsrs, lapse_base FROM cards WHERE id = ?')
    .bind(input.cardId)
    .first<{ id: number; word_id: number; due: string; fsrs: string; lapse_base: number }>();
  if (!row) throw new AppError(404, 'card not found');
  const before = JSON.parse(row.fsrs) as StoredCard;
  const rating = capForHint(input.rating, input.hintUsed);
  // Already graded since it was shown: the first try got through but its answer was lost.
  if (input.due && row.due !== input.due) return repeated(db, row, rating);
  const after = review(before, rating, now);
  // Only a typed answer that was checked wrong can be a near miss, not a give-up or a self-graded card.
  const almost = rating === Rating.Again && Boolean(input.almost) && input.correct === false && input.answer !== null;
  const lapseBase = almost
    ? row.lapse_base + after.lapses - before.lapses
    : keepsStreak(rating, input.hintUsed) && (await rightInARow(db, row.id))
      ? after.lapses
      : row.lapse_base;
  const leech = rating === Rating.Again && after.lapses - lapseBase >= LEECH_LAPSES;
  // Every write holds only while the card is as read above, so two tries
  // racing each other (a retry while the first is still running) grade once.
  const unchanged = { sql: 'EXISTS (SELECT 1 FROM cards WHERE id = ? AND due = ?)', bind: [row.id, row.due] };
  const results = await db.batch([
    logReview(
      db,
      {
        card: row.id,
        wordId: row.word_id,
        kind: 'review',
        rating,
        stateBefore: before.state,
        hintUsed: input.hintUsed,
        answer: input.answer,
        correct: input.correct,
        durationMs: input.durationMs,
      },
      now,
      unchanged,
    ),
    ...(leech
      ? [
          db
            .prepare(`UPDATE words SET leech_at = ?, updated_at = ? WHERE id = ? AND leech_at IS NULL AND status = 'graduated' AND ${unchanged.sql}`)
            .bind(iso(now), iso(now), row.word_id, ...unchanged.bind),
        ]
      : []),
    db
      .prepare('UPDATE cards SET due = ?, state = ?, lapses = ?, lapse_base = ?, fsrs = ? WHERE id = ? AND due = ?')
      .bind(after.due, after.state, after.lapses, lapseBase, JSON.stringify(after), row.id, row.due),
  ]);
  if (!results[0].meta.changes) return repeated(db, row, rating);
  return { due: after.due, rating, leech: leech && Boolean(results[1].meta.changes) };
}

/** Whether the card's last LEECH_RESET_STREAK - 1 reviews were all right: with a right answer being graded, that makes a run. */
async function rightInARow(db: D1Database, cardId: number): Promise<boolean> {
  const { results } = await db
    .prepare(`SELECT rating, hint_used FROM review_log WHERE card_id = ? AND kind = 'review' ORDER BY id DESC LIMIT ?`)
    .bind(cardId, LEECH_RESET_STREAK - 1)
    .all<{ rating: Grade; hint_used: number }>();
  return results.length === LEECH_RESET_STREAK - 1 && results.every((r) => keepsStreak(r.rating, Boolean(r.hint_used)));
}

/** The answer to a grade that was already counted: the card as it is now, and whether its word left review as a leech. */
async function repeated(db: D1Database, row: { id: number; word_id: number }, rating: Grade): Promise<{ due: string; rating: Grade; leech: boolean }> {
  const now = await db
    .prepare('SELECT c.due, w.leech_at FROM cards c JOIN words w ON w.id = c.word_id WHERE c.id = ?')
    .bind(row.id)
    .first<{ due: string; leech_at: string | null }>();
  return { due: now!.due, rating, leech: rating === Rating.Again && now!.leech_at !== null };
}

export interface Stats {
  reviewsDue: number;
  toCheck: number;
  inbox: number;
  pagesInProgress: number;
  learned: number;
  /** Words on pages started today, against the new-words setting. */
  newWordsToday: number;
  newWordsPerDay: number;
  /** Leeches waiting for a new approach, by list. */
  leeches: { listId: number; listName: string; count: number }[];
}

export async function stats(db: D1Database, dayStart: Date, dayEnd: Date): Promise<Stats> {
  // Words in archived lists wait for nothing until the list comes back.
  const counts = await db
    .prepare(`SELECT status, COUNT(*) AS n FROM words w WHERE status NOT IN ('unverified', 'inbox') OR ${NOT_ARCHIVED} GROUP BY status`)
    .all<{ status: WordStatus; n: number }>();
  const by = Object.fromEntries(counts.results.map((r) => [r.status, r.n])) as Partial<Record<WordStatus, number>>;
  const pages = await db.prepare(`SELECT COUNT(*) AS n FROM pages WHERE stage != 'graduated'`).first<{ n: number }>();
  const queue = await reviewQueue(db, dayStart, dayEnd, 0);
  const study = await getStudy(db);
  return {
    reviewsDue: queue.total,
    toCheck: by.unverified ?? 0,
    inbox: by.inbox ?? 0,
    pagesInProgress: pages?.n ?? 0,
    learned: by.graduated ?? 0,
    newWordsToday: await newWordsToday(db, dayStart),
    newWordsPerDay: study.newWordsPerDay,
    leeches: (
      await db
        .prepare(
          `SELECT l.id AS listId, l.name AS listName, COUNT(*) AS count FROM words w JOIN lists l ON l.id = w.list_id
           WHERE w.leech_at IS NOT NULL GROUP BY l.id ORDER BY l.id`,
        )
        .all<{ listId: number; listName: string; count: number }>()
    ).results,
  };
}

/** A word missed in review today, on its learned page: what "Practise today's misses" drills. */
export interface MissedWord {
  wordId: number;
  pageId: number;
}

/**
 * Words graded Again in review since the study day began, still in review
 * (not leeches, not set aside) and on a learned page, in page order.
 * Practising them after review keeps review's grades honest (Mikita, 15 Nov):
 * practice before review would make words look better remembered than they are.
 */
export async function missedToday(db: D1Database, dayStart: Date): Promise<MissedWord[]> {
  const rows = await db
    .prepare(
      `SELECT DISTINCT rl.word_id AS wordId, pw.page_id AS pageId, p.number, pw.position
       FROM review_log rl JOIN words w ON w.id = rl.word_id
       JOIN page_words pw ON pw.word_id = w.id JOIN pages p ON p.id = pw.page_id
       WHERE rl.kind = 'review' AND rl.rating = ? AND rl.reviewed_at >= ?
         AND w.status = 'graduated' AND w.leech_at IS NULL AND p.stage = 'graduated'
       ORDER BY p.number, pw.position`,
    )
    .bind(Rating.Again, iso(dayStart))
    .all<MissedWord>();
  return rows.results.map(({ wordId, pageId }) => ({ wordId, pageId }));
}

/** How far back "missed lately" looks, and the most words it gives. */
export const MISSED_DAYS = 30;
export const MISSED_MOST = 30;

/**
 * Words missed lately: answered Again in review over the last MISSED_DAYS,
 * or still more often wrong than right in kanji test practice (its word
 * questions, last answered in that time; it keeps totals, not when each
 * miss was, so such a question counts once). Only words review still asks,
 * on their learned pages: at most MISSED_MOST, the most missed.
 */
export async function missedLately(db: D1Database, now: Date): Promise<MissedWord[]> {
  const rows = await db
    .prepare(
      `WITH missed AS (
         SELECT word_id AS id, COUNT(*) AS n FROM review_log
         WHERE kind = 'review' AND rating = ?1 AND reviewed_at >= ?2 GROUP BY word_id
         UNION ALL
         SELECT CAST(substr(question, instr(question, ':') + 1) AS INTEGER), 1 FROM kanji_practice
         WHERE question NOT LIKE 'meaning:%' AND misses > rights AND updated_at >= ?2
       )
       SELECT w.id AS wordId, pw.page_id AS pageId
       FROM missed m JOIN words w ON w.id = m.id
       JOIN page_words pw ON pw.word_id = w.id JOIN pages p ON p.id = pw.page_id
       WHERE w.status = 'graduated' AND w.leech_at IS NULL AND p.stage = 'graduated'
       GROUP BY w.id, pw.page_id
       ORDER BY SUM(m.n) DESC, w.id LIMIT ?3`,
    )
    .bind(Rating.Again, iso(new Date(now.getTime() - MISSED_DAYS * 86_400_000)), MISSED_MOST)
    .all<MissedWord>();
  return rows.results;
}

/** Words on pages started since the study day began (pages you shape count what they hold now). */
export async function newWordsToday(db: D1Database, dayStart: Date): Promise<number> {
  const row = await db
    .prepare('SELECT COUNT(*) AS n FROM page_words pw JOIN pages p ON p.id = pw.page_id WHERE p.created_at >= ?')
    .bind(iso(dayStart))
    .first<{ n: number }>();
  return row?.n ?? 0;
}
