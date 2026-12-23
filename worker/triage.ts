import { DEFAULT_WEIGHT } from '../shared/lists';
import { newCard, Rating, review, State } from '../shared/scheduler';
import { type WordState as WordStatus } from '../shared/wordSearch';
import { insertCard, logReview } from './cards';
import { AppError, IN_LIST, iso, isUniqueViolation, NOT_ARCHIVED, toWord, type Word, type WordRow } from './db';
import { getWord } from './words';

// The check pass: which waiting words you know already.

export type TriageResult = 'known' | 'unknown' | 'ignore';

/**
 * The next words to check, from one list or from all of them. Across lists,
 * priority decides: a focused list first, then by weight, paused lists last.
 * Within a list, lowest Renshuu mastery first.
 */
export async function triageNext(
  db: D1Database,
  limit: number,
  { listId = null, now = new Date() }: { listId?: number | null; now?: Date } = {},
): Promise<{ words: Word[]; remaining: number }> {
  const where = `w.status = 'unverified' AND ${NOT_ARCHIVED}${listId === null ? '' : ` AND ${IN_LIST}`}`;
  const params = listId === null ? [] : [listId];
  const rows = await db
    .prepare(
      `SELECT w.* FROM words w LEFT JOIN lists l ON l.id = w.list_id WHERE ${where}
       ORDER BY IFNULL(l.focus_until > ?, 0) DESC, IFNULL(l.paused, 0), IFNULL(l.weight, ${DEFAULT_WEIGHT}) DESC, l.id,
         IFNULL(w.renshuu_mastery, 50), w.source_order
       LIMIT ?`,
    )
    .bind(...params, iso(now), limit)
    .all<WordRow>();
  const count = await db
    .prepare(`SELECT COUNT(*) AS n FROM words w WHERE ${where}`)
    .bind(...params)
    .first<{ n: number }>();
  return { words: rows.results.map(toWord), remaining: count?.n ?? 0 };
}

export async function triageAnswer(db: D1Database, wordId: number, result: TriageResult, now: Date): Promise<void> {
  const word = await getWord(db, wordId);
  if (word.status !== 'unverified') throw new AppError(409, 'word was already checked');
  const status: WordStatus = result === 'known' ? 'graduated' : result === 'unknown' ? 'inbox' : 'ignored';
  // One batch, so a word never ends up with cards but still unchecked. The
  // status guard makes a repeated answer change nothing.
  const stmts = [db.prepare(`UPDATE words SET status = ?, updated_at = ? WHERE id = ? AND status = 'unverified'`).bind(status, iso(now), wordId)];
  if (result === 'known') {
    // Recalled Japanese→meaning now: that card starts as reviewed.
    // Meaning→Japanese is untested, so it starts as a new card.
    // Only if this answer is the one that counted: a late "didn't know"
    // that got in first leaves the word in the inbox, without cards.
    const counted = { sql: `(SELECT status FROM words WHERE id = ?) = 'graduated'`, bind: [wordId] };
    const reading = review(newCard(now), Rating.Good, now);
    stmts.push(
      insertCard(db, wordId, 'jp_en', reading, now, counted),
      insertCard(db, wordId, 'en_jp', newCard(now), now, counted),
      logReview(db, { card: 'jp_en', wordId, kind: 'triage', rating: Rating.Good, stateBefore: State.New, correct: true }, now, counted),
    );
  }
  let results: D1Result[];
  try {
    results = await db.batch(stmts);
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError(409, 'word was already checked');
    throw e;
  }
  // Another answer got in between the read and this batch.
  if (!results[0].meta.changes) throw new AppError(409, 'word was already checked');
}
