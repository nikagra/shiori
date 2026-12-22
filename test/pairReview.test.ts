import { beforeEach, describe, expect, it } from 'vitest';
import { checkPair, nextGroup, oneSideToday, pairGroups, PAIR_NEW_PER_DAY, pickPairsToday, type PairCardRow } from '../shared/pairReview';
import { Rating } from '../shared/scheduler';
import * as pairs from '../worker/pairs';
import { pairReviewCount, pairReviewQueue, setPairsIntroduced, submitPairReview } from '../worker/pairReview';
import { createTestDb } from './d1';

const DAY = 86_400_000;
const now = new Date('2026-12-22T10:00:00Z');
const dayStart = new Date('2026-12-22T03:00:00Z');
const dayEnd = new Date('2026-12-23T03:00:00Z');
const later = (days: number) => ({ start: new Date(dayStart.getTime() + days * DAY), end: new Date(dayEnd.getTime() + days * DAY), now: new Date(now.getTime() + days * DAY) });

const card = (cardId: number, pairId: number, side: PairCardRow['side'], due: string, extra: Partial<PairCardRow> = {}): PairCardRow => ({
  cardId,
  pairId,
  side,
  due,
  reviewed: false,
  reviewedToday: false,
  ...extra,
});

describe('learning pairs', () => {
  it('groups a set’s ordered pairs in threes, leaving out pairs easy to confuse', () => {
    const kinds = ['transitivity', 'confusable', 'direction', 'transitivity', 'transitivity', 'transitivity', 'transitivity', 'transitivity'] as const;
    const list = kinds.map((kind, i) => ({ kind, id: i + 1, introduced: i < 4 }));
    expect(pairGroups(list).map((g) => g.map((p) => p.id))).toEqual([
      [1, 3, 4],
      [5, 6, 7, 8],
    ]);
    expect(nextGroup(list)).toBe(2);
    expect(nextGroup(list.map((p) => ({ ...p, introduced: true })))).toBeNull();
  });

  it('checks a pair typed in its order, in kana or romaji or its spelling', () => {
    const p = { first: { kanji: '開く', kana: 'あく' }, second: { kanji: '開ける', kana: 'あける' } };
    expect(checkPair(p, { first: 'aku', second: '開ける' }).correct).toBe(true);
    const swapped = checkPair(p, { first: 'あける', second: 'あく' });
    expect(swapped).toMatchObject({ correct: false, right: { first: false, second: false }, typed: { first: 'あける', second: 'あく' } });
  });
});

describe('today’s pairs', () => {
  const end = dayEnd;
  it('asks one side of a pair a day: the one asked today, else the one due first, its meanings on a tie', () => {
    const due = '2026-12-22T00:00:00Z';
    const a = card(1, 1, 'meaning', due);
    const b = card(2, 1, 'pair', due);
    expect(oneSideToday([a, b], [a, b])).toBe(a);
    expect(oneSideToday([a, b], [a, { ...b, due: '2026-12-21T00:00:00Z' }])?.side).toBe('pair');
    // Its meanings were asked today: the pair waits, though due.
    expect(oneSideToday([{ ...a, reviewedToday: true, due: '2026-12-30T00:00:00Z' }, b], [b])).toBeNull();
  });

  it('puts pairs in review first, the longest overdue first, then new ones up to the day’s limit', () => {
    const cards = [
      card(1, 1, 'meaning', '2026-12-20T00:00:00Z', { reviewed: true }),
      card(2, 2, 'meaning', '2026-12-18T00:00:00Z', { reviewed: true }),
      ...Array.from({ length: 8 }, (_, i) => card(10 + i, 10 + i, 'meaning', '2026-12-22T00:00:00Z')),
      card(30, 30, 'meaning', end.toISOString(), { reviewed: true }),
    ];
    const ids = [1, 2, ...Array.from({ length: 8 }, (_, i) => 10 + i), 30];
    const picked = pickPairsToday(cards, ids, { dayEnd: end, newToday: 0 });
    expect(picked.map((c) => c.pairId)).toEqual([2, 1, 10, 11, 12, 13, 14]);
    expect(picked).toHaveLength(2 + PAIR_NEW_PER_DAY);
    expect(pickPairsToday(cards, ids, { dayEnd: end, newToday: 4 })).toHaveLength(3);
  });
});

describe('pair review', () => {
  let db: D1Database;
  beforeEach(() => {
    db = createTestDb();
  });

  it('starts a pair the day after it is introduced, with two sides on different days', async () => {
    const [aku] = (await pairs.getSet(db, 1)).pairs.filter((p) => p.first.kana === 'あく');
    await setPairsIntroduced(db, [aku.id], true, now);
    expect((await pairs.getPair(db, aku.id)).introduced).toBe(true);
    expect(await pairReviewCount(db, dayStart, dayEnd, now)).toEqual({ due: 0, introduced: 1 });

    const next = later(1);
    const q = await pairReviewQueue(db, next.start, next.end, next.now);
    expect(q.total).toBe(1);
    expect(q.items[0]).toMatchObject({ side: 'meaning', pair: { id: aku.id } });
    expect(q.items[0].intervals.good).toBeGreaterThanOrEqual(1);
    await submitPairReview(db, { cardId: q.items[0].cardId, rating: Rating.Good, answer: null, correct: null, durationMs: 1200, due: q.items[0].due }, next.now);
    // The same answer sent twice counts once.
    await submitPairReview(db, { cardId: q.items[0].cardId, rating: Rating.Good, answer: null, correct: null, durationMs: 1200, due: q.items[0].due }, next.now);
    expect((await db.prepare('SELECT COUNT(*) AS n FROM pair_review_log').first<{ n: number }>())!.n).toBe(1);
    // Its other side was due too, but waits for another day.
    expect((await pairReviewCount(db, next.start, next.end, next.now)).due).toBe(0);
    const after = later(2);
    const q2 = await pairReviewQueue(db, after.start, after.end, after.now);
    expect(q2.items.map((i) => i.side)).toEqual(['pair']);
  });

  it('leaves pairs easy to confuse out, and introducing again keeps the first day', async () => {
    const set = await pairs.createSet(db, { name: 'Test' }, now);
    const p = await pairs.createPair(
      db,
      {
        kind: 'confusable',
        first: { kanji: '自転車', kana: 'じてんしゃ', seq: null, meaning: 'bicycle' },
        second: { kanji: '自動車', kana: 'じどうしゃ', seq: null, meaning: 'car' },
        hook: null,
        sets: [set.id],
      },
      now,
    );
    await setPairsIntroduced(db, [p.id, 1], true, new Date(now.getTime() - 2 * DAY));
    await setPairsIntroduced(db, [1], true, now);
    expect(await pairReviewCount(db, dayStart, dayEnd, now)).toEqual({ due: 1, introduced: 1 });
    await expect(setPairsIntroduced(db, [], true, now)).rejects.toThrow('pairs must list');
  });

  it('dates a card’s first review to the check, though it is made later', async () => {
    const checked = new Date(now.getTime() - 3 * DAY);
    await setPairsIntroduced(db, [1], true, checked);
    await pairReviewQueue(db, dayStart, dayEnd, now);
    const rows = await db.prepare('SELECT fsrs FROM pair_cards').all<{ fsrs: string }>();
    expect(rows.results.map((r) => JSON.parse(r.fsrs).last_review)).toEqual([checked.toISOString(), checked.toISOString()]);
  });

  it('deletes a pair’s cards and reviews with it', async () => {
    await setPairsIntroduced(db, [1], true, new Date(now.getTime() - DAY));
    const [item] = (await pairReviewQueue(db, dayStart, dayEnd, now)).items;
    await submitPairReview(db, { cardId: item.cardId, rating: Rating.Again, answer: 'x', correct: false, durationMs: null, due: item.due }, now);
    await pairs.deletePair(db, 1);
    expect((await db.prepare('SELECT COUNT(*) AS n FROM pair_cards').first<{ n: number }>())!.n).toBe(0);
    await setPairsIntroduced(db, [2], true, new Date(now.getTime() - DAY));
    await pairReviewQueue(db, dayStart, dayEnd, now);
    expect((await pairs.deleteSet(db, 1)).pairsDeleted).toBe(52);
    expect((await db.prepare('SELECT COUNT(*) AS n FROM pair_cards').first<{ n: number }>())!.n).toBe(0);
  });
});
