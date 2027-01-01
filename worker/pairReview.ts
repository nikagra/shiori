import {
  LEARNED_KINDS,
  PAIR_CARD_SIDES,
  PAIR_NEW_PER_DAY,
  PAIRS_PER_GO,
  pickPairsToday,
  type PairCardRow,
  type PairCardSide,
  type PairReviewCount,
  type PairReviewQueue,
} from '../shared/pairReview';
import { graduate, intervals, review, type Grade, type StoredCard } from '../shared/scheduler';
import { PAIR_SIDES } from '../shared/pairs';
import { TEST_ROWS, type PairPracticeResult } from '../shared/pairTest';
import { AppError, iso } from './db';
import { pairsById } from './pairs';

// Pair review (shared/pairReview.ts; migration 0016_pair_cards). A pair's
// cards are made when review first needs them, for each pair introduced that
// has an order (not a confusable one). A pair introduced today starts the
// next day.

/** Pairs marked introduced (after their group's check, or "I know these") or not, by id. */
export async function setPairsIntroduced(db: D1Database, ids: unknown, introduced: unknown, now: Date): Promise<void> {
  if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !ids.every((id) => Number.isInteger(id) && id > 0)) throw new AppError(400, 'pairs must list 1–200 pair ids');
  if (typeof introduced !== 'boolean') throw new AppError(400, 'introduced must be true or false');
  // Introduced again, a pair keeps the day it first was, and its cards.
  await db
    .prepare('UPDATE pairs SET introduced_at = CASE WHEN ?1 IS NULL THEN NULL ELSE IFNULL(introduced_at, ?1) END, updated_at = ?2 WHERE id IN (SELECT value FROM json_each(?3))')
    .bind(introduced ? iso(now) : null, iso(now), JSON.stringify(ids))
    .run();
}

/** The pairs to review, in the order they were introduced (a group in its set's order). */
async function introduced(db: D1Database): Promise<{ id: number; introducedAt: string }[]> {
  const rows = await db
    .prepare(
      `SELECT p.id, p.introduced_at AS introducedAt,
         (SELECT printf('%06d %06d', s.position, sp.position) FROM pair_set_pairs sp JOIN pair_sets s ON s.id = sp.set_id
          WHERE sp.pair_id = p.id ORDER BY 1 LIMIT 1) AS place
       FROM pairs p WHERE p.introduced_at IS NOT NULL AND p.kind IN (SELECT value FROM json_each(?)) ORDER BY p.introduced_at, place, p.id`,
    )
    .bind(JSON.stringify(LEARNED_KINDS))
    .all<{ id: number; introducedAt: string }>();
  return rows.results.map(({ id, introducedAt }) => ({ id, introducedAt }));
}

interface CardRow extends PairCardRow {
  fsrs: string;
}

async function cardsOf(db: D1Database, dayStart: Date): Promise<CardRow[]> {
  const rows = await db
    .prepare(
      `SELECT id AS cardId, pair_id AS pairId, side, due, fsrs,
         EXISTS (SELECT 1 FROM pair_review_log g WHERE g.card_id = pair_cards.id) AS reviewed,
         EXISTS (SELECT 1 FROM pair_review_log g WHERE g.card_id = pair_cards.id AND g.reviewed_at >= ?) AS reviewedToday
       FROM pair_cards`,
    )
    .bind(iso(dayStart))
    .all<Omit<CardRow, 'reviewed' | 'reviewedToday'> & { reviewed: number; reviewedToday: number }>();
  return rows.results.map((r) => ({ ...r, reviewed: r.reviewed === 1, reviewedToday: r.reviewedToday === 1 }));
}

/** Cards made in one INSERT: D1 takes at most 100 bound values a query. */
const CARDS_PER_INSERT = 12;

/**
 * Makes the cards these pairs lack, one per side. The group's check counts
 * as each card's first review, as finishing a page does for a word's
 * (graduate), so its gaps grow 1, 2, 4, 8 days (the side asked second
 * starts a day or so later: one side a day). Due now, or at the end
 * of the study day for a pair introduced during it.
 */
async function addMissingCards(db: D1Database, pairs: readonly { id: number; introducedAt: string }[], have: readonly CardRow[], dayStart: Date, dayEnd: Date, now: Date) {
  const existing = new Set(have.map((c) => `${c.pairId}:${c.side}`));
  const rows = pairs.flatMap((p) =>
    PAIR_CARD_SIDES.filter((side) => !existing.has(`${p.id}:${side}`)).map((side) => {
      // Its first review is the check, when it was introduced, though the card is made later.
      const card = graduate(new Date(p.introducedAt), p.introducedAt >= iso(dayStart) ? dayEnd : now);
      return [p.id, side, card.due, card.state, card.lapses, JSON.stringify(card), iso(now)];
    }),
  );
  if (!rows.length) return false;
  const inserts = [];
  for (let i = 0; i < rows.length; i += CARDS_PER_INSERT) {
    const chunk = rows.slice(i, i + CARDS_PER_INSERT);
    inserts.push(
      db.prepare(`INSERT OR IGNORE INTO pair_cards (pair_id, side, due, state, lapses, fsrs, created_at) VALUES ${chunk.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ')}`).bind(...chunk.flat()),
    );
  }
  await db.batch(inserts);
  return true;
}

/** Today's cards, one per pair, after making any cards the pairs lack; and how many pairs are introduced. */
async function today(db: D1Database, dayStart: Date, dayEnd: Date, now: Date, newPerDay = PAIR_NEW_PER_DAY) {
  const list = await introduced(db);
  let cards = await cardsOf(db, dayStart);
  if (await addMissingCards(db, list, cards, dayStart, dayEnd, now)) cards = await cardsOf(db, dayStart);
  // New pairs started today: their first review was today.
  const started = await db
    .prepare('SELECT COUNT(*) AS n FROM (SELECT pair_id FROM pair_review_log GROUP BY pair_id HAVING MIN(reviewed_at) >= ?)')
    .bind(iso(dayStart))
    .first<{ n: number }>();
  // A pair introduced today starts tomorrow.
  const asked = list.filter((p) => p.introducedAt < iso(dayStart)).map((p) => p.id);
  const picked = pickPairsToday(cards, asked, { dayEnd, newToday: started?.n ?? 0, newPerDay });
  return { picked, introduced: list.length, fsrs: new Map(cards.map((c) => [c.cardId, c.fsrs])) };
}

/** How many pairs are due today, for Today and the Pairs screen. */
export async function pairReviewCount(db: D1Database, dayStart: Date, dayEnd: Date, now: Date): Promise<PairReviewCount> {
  const { picked, introduced } = await today(db, dayStart, dayEnd, now);
  return { due: picked.length, introduced };
}

/** Today's pairs to review, PAIRS_PER_GO at a time, each with its side asked. */
export async function pairReviewQueue(db: D1Database, dayStart: Date, dayEnd: Date, now: Date): Promise<PairReviewQueue> {
  const { picked, fsrs } = await today(db, dayStart, dayEnd, now);
  const go = picked.slice(0, PAIRS_PER_GO);
  const pairs = new Map((await pairsById(db, go.map((c) => c.pairId))).map((p) => [p.id, p]));
  return {
    total: picked.length,
    items: go.flatMap((c) => {
      const pair = pairs.get(c.pairId);
      return pair ? [{ pair, cardId: c.cardId, side: c.side, due: c.due, intervals: intervals(JSON.parse(fsrs.get(c.cardId)!) as StoredCard, now) }] : [];
    }),
  };
}

export interface PairReviewInput {
  cardId: number;
  rating: Grade;
  answer: string | null;
  correct: boolean | null;
  durationMs: number | null;
  /** The card's due date when it was shown: an answer that already got through changes nothing the second time. */
  due: string | null;
}

/** Grades one side of a pair, as a kanji's side is graded. */
export async function submitPairReview(db: D1Database, input: PairReviewInput, now: Date): Promise<{ due: string; rating: Grade }> {
  const row = await db
    .prepare('SELECT id, pair_id, side, due, fsrs FROM pair_cards WHERE id = ?')
    .bind(input.cardId)
    .first<{ id: number; pair_id: number; side: PairCardSide; due: string; fsrs: string }>();
  if (!row) throw new AppError(404, 'pair card not found');
  if (input.due && row.due !== input.due) return { due: row.due, rating: input.rating };
  const before = JSON.parse(row.fsrs) as StoredCard;
  const after = review(before, input.rating, now);
  // Both writes hold only while the card is as read above, so two tries racing each other grade once.
  const [logged] = await db.batch([
    db
      .prepare(
        `INSERT INTO pair_review_log (card_id, pair_id, side, rating, state_before, answer, correct, duration_ms, reviewed_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM pair_cards WHERE id = ? AND due = ?)`,
      )
      .bind(
        row.id,
        row.pair_id,
        row.side,
        input.rating,
        before.state,
        input.answer,
        input.correct === null ? null : input.correct ? 1 : 0,
        input.durationMs,
        iso(now),
        row.id,
        row.due,
      ),
    db.prepare('UPDATE pair_cards SET due = ?, state = ?, lapses = ?, fsrs = ? WHERE id = ? AND due = ?').bind(after.due, after.state, after.lapses, JSON.stringify(after), row.id, row.due),
  ]);
  if (!logged.meta.changes) {
    const current = await db.prepare('SELECT due FROM pair_cards WHERE id = ?').bind(row.id).first<{ due: string }>();
    return { due: current!.due, rating: input.rating };
  }
  return { due: after.due, rating: input.rating };
}

/** End-to-end tests only: the introduced pairs as if introduced yesterday, and every pair card due now (or only the `sides`, the others in a week). */
export async function makePairsDue(db: D1Database, now: Date, sides?: readonly string[]): Promise<void> {
  const yesterday = iso(new Date(now.getTime() - 86_400_000));
  const later = iso(new Date(now.getTime() + 7 * 86_400_000));
  const dueOf = (side: string) => (!sides || sides.includes(side) ? iso(now) : later);
  const cards = await db.prepare('SELECT id, side, fsrs FROM pair_cards').all<{ id: number; side: string; fsrs: string }>();
  await db.batch([
    db.prepare('UPDATE pairs SET introduced_at = ? WHERE introduced_at IS NOT NULL').bind(yesterday),
    ...cards.results.map((r) =>
      db.prepare('UPDATE pair_cards SET due = ?, fsrs = ? WHERE id = ?').bind(dueOf(r.side), JSON.stringify({ ...(JSON.parse(r.fsrs) as StoredCard), due: dueOf(r.side) }), r.id),
    ),
  ]);
}

// ---------------------------------------------------------------- test practice (shared/pairTest.ts)

/** The pairs whose last test answer, on either side, was a miss. */
export async function missedInPractice(db: D1Database): Promise<number[]> {
  const rows = await db.prepare('SELECT DISTINCT pair_id FROM pair_practice WHERE right = 0 ORDER BY pair_id').all<{ pair_id: number }>();
  return rows.results.map((r) => r.pair_id);
}

/** Keeps each side's last test answer; no review grades. */
export async function recordPractice(db: D1Database, body: unknown, now: Date): Promise<void> {
  const results = (body && typeof body === 'object' ? (body as { results?: unknown }).results : undefined) as PairPracticeResult[] | undefined;
  // A sheet's answers: a row a pair, a side each.
  const most = TEST_ROWS * PAIR_SIDES.length;
  if (!Array.isArray(results) || !results.length || results.length > most) throw new AppError(400, `results must list 1–${most} answers`);
  for (const r of results) {
    if (!r || !Number.isInteger(r.pairId) || !PAIR_SIDES.includes(r.side) || typeof r.right !== 'boolean') throw new AppError(400, 'each result needs pairId, side (first or second) and right');
  }
  await db.batch(
    results.map((r) =>
      db
        .prepare(
          `INSERT INTO pair_practice (pair_id, side, right, answered_at) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM pairs WHERE id = ?1)
           ON CONFLICT (pair_id, side) DO UPDATE SET right = excluded.right, answered_at = excluded.answered_at`,
        )
        .bind(r.pairId, r.side, r.right ? 1 : 0, iso(now)),
    ),
  );
}
