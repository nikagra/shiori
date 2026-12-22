import { beforeEach, describe, expect, it } from 'vitest';
import { answerKana, checkCell, drawTest, testable } from '../shared/pairTest';
import type { Pair, PairSentence } from '../shared/pairs';
import * as pairs from '../worker/pairs';
import { missedInPractice, recordPractice } from '../worker/pairReview';
import { createTestDb } from './d1';

const now = new Date('2026-12-22T18:00:00Z');
const kimeru = { kanji: '決める', kana: 'きめる' };
const hanasu = { kanji: '離す', kana: 'はなす' };

describe('a test cell', () => {
  it('reads the answer as its word does', () => {
    expect(answerKana(kimeru, '決めた')).toBe('きめた');
    expect(answerKana(hanasu, '離さないで')).toBe('はなさないで');
    expect(answerKana({ kanji: '入る', kana: 'はいる' }, '入って')).toBe('はいって');
    // Written in kana already, or not as the word is.
    expect(answerKana(kimeru, 'きめた')).toBe('きめた');
    expect(answerKana({ kanji: null, kana: 'あげる' }, 'あげた')).toBe('あげた');
    // A kana that doesn't end as the spelling does: taken as written, so only the spelling counts.
    expect(answerKana({ kanji: '良くする', kana: 'よくすル' }, '良くした')).toBe('良くした');
    expect(answerKana({ kanji: '良くする', kana: 'よくする' }, '良くし')).toBe('よくし');
  });

  it('takes the form asked in kana, romaji or as written; the dictionary form is the right verb in the wrong form', () => {
    expect(checkCell('きめた', kimeru, '決めた')).toBe('right');
    expect(checkCell('kimeta', kimeru, '決めた')).toBe('right');
    expect(checkCell('決めた', kimeru, '決めた')).toBe('right');
    expect(checkCell('きめる', kimeru, '決めた')).toBe('form');
    expect(checkCell('きまった', kimeru, '決めた')).toBe('wrong');
    expect(checkCell('', kimeru, '決めた')).toBe('wrong');
  });
});

const sentence = (side: 'first' | 'second', n: number): PairSentence => ({ side, sentence: `文${n}＿＿。`, hint: null, answer: 'x' });
const pair = (id: number, extra: Partial<Pair> = {}): Pair => ({
  id,
  kind: 'transitivity',
  first: { kanji: null, kana: `a${id}`, seq: null, meaning: '' },
  second: { kanji: null, kana: `b${id}`, seq: null, meaning: '' },
  hook: null,
  sentences: [sentence('first', 1), sentence('second', 2), sentence('second', 3)],
  sets: [1],
  introduced: false,
  ...extra,
});

describe('drawing a test', () => {
  it('takes five pairs with a sentence a side, those missed last time first', () => {
    const list = [
      ...Array.from({ length: 8 }, (_, i) => pair(i + 1)),
      pair(20, { sentences: [sentence('first', 1)] }),
      pair(21, { kind: 'confusable' }),
    ];
    expect(list.filter(testable).map((p) => p.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    let seed = 7;
    const seeded = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const rows = drawTest(list, new Set([7, 8]), seeded);
    expect(rows).toHaveLength(5);
    expect(new Set(rows.slice(0, 2).map((r) => r.pair.id))).toEqual(new Set([7, 8]));
    for (const r of rows) {
      expect(r.cells.first.sentence.side).toBe('first');
      expect(r.cells.second.sentence.side).toBe('second');
    }
  });
});

describe('test practice answers', () => {
  let db: D1Database;
  beforeEach(() => {
    db = createTestDb();
  });

  it('keeps each side’s last answer, and goes with its pair', async () => {
    await recordPractice(db, { results: [{ pairId: 1, side: 'first', right: false }, { pairId: 1, side: 'second', right: true }, { pairId: 2, side: 'first', right: false }] }, now);
    expect(await missedInPractice(db)).toEqual([1, 2]);
    await recordPractice(db, { results: [{ pairId: 1, side: 'first', right: true }, { pairId: 999, side: 'first', right: false }] }, now);
    expect(await missedInPractice(db)).toEqual([2]);
    await pairs.deletePair(db, 2);
    expect(await missedInPractice(db)).toEqual([]);
    for (const bad of [{ pairId: 1, side: 'third', right: true }, { pairId: 1, side: 'first', right: 1 }, { pairId: 'x', side: 'first', right: true }, null]) {
      await expect(recordPractice(db, { results: [bad] }, now)).rejects.toThrow('each result needs');
    }
    for (const bad of [{}, { results: [] }, { results: Array(11).fill({ pairId: 1, side: 'first', right: true }) }]) {
      await expect(recordPractice(db, bad, now)).rejects.toThrow('results must list 1–10 answers');
    }
    // A set's deletion takes its pairs' answers too.
    await recordPractice(db, { results: [{ pairId: 3, side: 'first', right: false }] }, now);
    await pairs.deleteSet(db, 1);
    expect(await db.prepare('SELECT COUNT(*) AS n FROM pair_practice').first<{ n: number }>()).toEqual({ n: 0 });
  });
});
