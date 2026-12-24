import { describe, expect, it } from 'vitest';
import { askedReadings, checkReadings, KANJI_NEW_PER_DAY, kunBoxes, kunParts, oneKindToday, pickToday, sidesOf, vectorsOf, wordFor, type KanjiCardRow, type KanjiVector } from '../shared/kanjiReview';
import { parseRenshuuExport } from '../shared/renshuu';
import { graduate, Rating } from '../shared/scheduler';
import * as repo from './repo';
import * as courses from '../worker/kanjiCourses';
import { lookUpWords } from '../worker/dict';
import { kanjiReviewCount, kanjiReviewInfo, kanjiReviewQueue, setKanjiReading, submitKanjiReview } from '../worker/kanjiReview';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createDictDb, createTestDb } from './d1';

const DAY = 86_400_000;

describe('the readings a kanji review asks', () => {
  const bright = { on: ['メイ', 'ミョウ'], kun: ['あか.るい', 'あ.ける'] };
  it('are the ones your words use, and the ones switched on by hand, less the ones switched off', () => {
    expect(askedReadings(bright, ['メイ', 'あか.るい'], new Map())).toEqual({ on: ['メイ'], kun: ['あか.るい'] });
    expect(askedReadings(bright, ['メイ', 'あか.るい'], new Map([['メイ', false], ['あ.ける', true]]))).toEqual({ on: [], kun: ['あか.るい', 'あ.ける'] });
  });

  it('give a kanji its on and kun sides only while it has such a reading', () => {
    expect(vectorsOf({ on: ['メイ'], kun: [] })).toEqual(['writing', 'meaning', 'on']);
    expect(vectorsOf({ on: [], kun: ['よる'] })).toEqual(['writing', 'meaning', 'kun']);
  });

  it('give each on reading and each kun stem a side of its own, asked in a word that reads it so, the next one each time', () => {
    const sides = sidesOf({ on: ['メイ'], kun: ['あか.るい', 'あか.り', 'あ.ける'] });
    expect(sides.map((s) => [s.vector, s.reading, s.readings])).toEqual([
      ['writing', '', []],
      ['meaning', '', []],
      ['on', 'メイ', ['メイ']],
      ['kun', 'あか', ['あか.るい', 'あか.り']],
      ['kun', 'あ', ['あ.ける']],
    ]);
    const words = [
      { w: '説明', r: ['メイ'] },
      { w: '明るい', r: ['あか.るい'] },
      { w: '明日', r: [] },
      { w: '発明', r: ['メイ'] },
    ];
    const on = sides[2];
    expect([0, 1, 2].map((turn) => wordFor(on, words, (x) => x.r, turn)?.w)).toEqual(['説明', '発明', '説明']);
    expect(wordFor(sides[3], words, (x) => x.r, 7)?.w).toBe('明るい');
    expect(wordFor(sides[4], words, (x) => x.r, 0)).toBeNull();
    // Words learned on a page first; the others only while none of them reads it so.
    const learned = (x: { w: string }) => x.w === '発明';
    expect([0, 1].map((turn) => wordFor(on, words, (x) => x.r, turn, learned)?.w)).toEqual(['発明', '発明']);
    expect(wordFor(sides[3], words, (x) => x.r, 0, learned)?.w).toBe('明るい');
  });

  it('show a kun reading’s okurigana and ask its stem', () => {
    expect(kunParts('あか.るい')).toEqual({ stem: 'あか', okurigana: 'るい' });
    expect(kunParts('-び')).toEqual({ stem: 'び', okurigana: '' });
  });
});

describe('typed readings', () => {
  it('count in any order, on readings typed in hiragana or romaji', () => {
    expect(checkReadings(['みょう', 'mei'], ['メイ', 'ミョウ'], 'on').right).toBe(true);
    const half = checkReadings(['めい', 'みん'], ['メイ', 'ミョウ'], 'on');
    expect(half.right).toBe(false);
    expect(half.answers).toEqual([
      { typed: 'めい', reading: 'メイ' },
      { typed: 'みん', reading: null },
    ]);
  });

  it('take a kun reading’s stem or the whole word, the whole one first', () => {
    expect(checkReadings(['あか'], ['あか.るい'], 'kun').right).toBe(true);
    expect(checkReadings(['あかるい'], ['あか.るい'], 'kun').right).toBe(true);
    // One box per stem: 細 is ほそ and こま, whichever word's ending you type.
    expect(kunBoxes(['ほそ.い', 'ほそ.る', 'こま.か', 'こま.かい']).map((b) => [b.stem, b.okurigana, b.readings.length])).toEqual([
      ['ほそ', '', 2],
      ['こま', '', 2],
    ]);
    expect(checkReadings(['ほそ', 'こま'], ['ほそ.い', 'ほそ.る', 'こま.か', 'こま.かい'], 'kun').right).toBe(true);
    expect(checkReadings(['ほそる', 'こまかい'], ['ほそ.い', 'ほそ.る', 'こま.か', 'こま.かい'], 'kun').right).toBe(true);
    expect(checkReadings(['ほそ', 'ほそ'], ['ほそ.い', 'ほそ.る', 'こま.か', 'こま.かい'], 'kun').right).toBe(false);
    // A box shows its ending when it has one (明＿るい, 明＿ける): a reading goes in its own box only.
    expect(checkReadings(['あか', 'あ'], ['あか.るい', 'あ.ける'], 'kun').right).toBe(true);
    expect(checkReadings(['あける', 'あかるい'], ['あか.るい', 'あ.ける'], 'kun').right).toBe(false);
    // あ.ける and あ.く share a stem: one box.
    expect(checkReadings(['あ'], ['あ.ける', 'あ.く'], 'kun').right).toBe(true);
    // Boxes with the same okurigana (none here) take their readings in any order.
    expect(checkReadings(['よる', 'よ'], ['よ', 'よる'], 'kun').right).toBe(true);
    // An empty box is a miss.
    expect(checkReadings([''], ['よる'], 'kun').right).toBe(false);
  });
});

describe('today’s kanji', () => {
  const end = new Date('2026-12-14T03:00:00Z');
  const card = (cardId: number, literal: string, vector: KanjiVector, state: number, due: string, reading = ''): KanjiCardRow => ({ cardId, literal, vector, reading, due, reviewed: state !== 0 });
  const all = ['writing:', 'meaning:', 'on:', 'kun:'];

  it('come with their due sides in asking order, reviews (most overdue first) before new kanji', () => {
    const cards = [
      card(1, '明', 'meaning', 2, '2026-12-13T10:00:00Z'),
      card(2, '明', 'kun', 2, '2026-12-20T10:00:00Z'),
      card(3, '明', 'writing', 2, '2026-12-12T10:00:00Z'),
      card(4, '夜', 'meaning', 0, '2026-12-13T10:00:00Z'),
      card(5, '夜', 'writing', 0, '2026-12-13T10:00:00Z'),
      card(6, '日', 'meaning', 2, '2026-12-10T10:00:00Z'),
    ];
    const sides = new Map([
      ['夜', all],
      ['明', all],
      ['日', all],
    ]);
    const picked = pickToday(cards, sides, { dayEnd: end, newToday: 0 });
    // Writing on a day of its own: 明's is due first, 夜's sides are new (meaning first, writing another day).
    expect(picked.map((k) => [k.literal, k.cards.map((c) => c.vector)])).toEqual([
      ['日', ['meaning']],
      ['明', ['writing']],
      ['夜', ['meaning']],
    ]);
  });

  it('ask writing and the other sides on different days, keeping to the kind asked today', () => {
    const d = '2026-12-13T10:00:00Z';
    const w = { ...card(1, '明', 'writing', 2, d) };
    const m = { ...card(2, '明', 'meaning', 2, d) };
    const k = { ...card(3, '明', 'kun', 2, '2026-12-12T10:00:00Z') };
    // The others are due first.
    expect(oneKindToday([w, m, k], [w, m, k]).map((c) => c.vector)).toEqual(['meaning', 'kun']);
    // Writing asked today: only writing today, even with the others due.
    expect(oneKindToday([{ ...w, reviewedToday: true }, m, k], [m, k])).toEqual([]);
    // The others asked today: writing waits.
    expect(oneKindToday([w, { ...m, reviewedToday: true }, k], [w, k]).map((c) => c.vector)).toEqual(['kun']);
    // Only one kind due: that one.
    expect(oneKindToday([w, m], [w])).toEqual([w]);
  });

  it('count a kanji with a side already reviewed as in review, not new, its new side coming along', () => {
    const cards = [card(1, '明', 'meaning', 2, '2026-12-20T10:00:00Z'), card(2, '明', 'kun', 0, '2026-12-13T10:00:00Z')];
    const sides = new Map([['明', all]]);
    expect(pickToday(cards, sides, { dayEnd: end, newToday: KANJI_NEW_PER_DAY })).toEqual([{ literal: '明', cards: [cards[1]] }]);
  });

  it('leave out sides a kanji no longer has, and new kanji past the day’s limit', () => {
    const sides = new Map(Array.from({ length: KANJI_NEW_PER_DAY + 2 }, (_, i) => [String.fromCodePoint(0x4e00 + i), ['meaning:']]));
    const cards = [...sides.keys()].flatMap((k, i) => [card(i * 2, k, 'meaning', 0, '2026-12-13T10:00:00Z'), card(i * 2 + 1, k, 'on', 0, '2026-12-13T10:00:00Z')]);
    expect(pickToday(cards, sides, { dayEnd: end, newToday: 0 })).toHaveLength(KANJI_NEW_PER_DAY);
    expect(pickToday(cards, sides, { dayEnd: end, newToday: KANJI_NEW_PER_DAY - 3 })).toHaveLength(3);
    expect(pickToday(cards, sides, { dayEnd: end, newToday: 0 })[0].cards.map((c) => c.vector)).toEqual(['meaning']);
    // Not due before the day ends: not today.
    expect(pickToday([card(1, '一', 'meaning', 2, end.toISOString())], sides, { dayEnd: end, newToday: 0 })).toEqual([]);
  });
});

describe('kanji review', () => {
  const now = new Date('2026-12-13T10:00:00Z');
  const dayStart = new Date('2026-12-13T03:00:00Z');
  const dayEnd = new Date('2026-12-14T03:00:00Z');

  async function setUp() {
    const db = createTestDb();
    const dict = createDictDb();
    const vocab = await repo.createList(db, 'Sakura Kanji Vocab', now);
    await repo.importWords(db, parseRenshuuExport('夜/よる - night\n夜明け/よあけ - dawn').words, vocab.id, now);
    // Their per-kanji furigana come from the dictionary.
    await lookUpWords(db, dict);
    const [sakura] = await courses.listCourses(db);
    await courses.updateCourse(db, sakura.id, { listId: vocab.id }, now);
    return { db, dict, vocab };
  }

  it('makes cards for introduced kanji, the readings from their lesson words, from the day after', async () => {
    const { db, dict } = await setUp();
    expect(await kanjiReviewCount(db, dict, dayStart, dayEnd, now)).toEqual({ due: 0, introduced: 0 });
    await repo.setKanjiIntroduced(db, ['夜'], true, now);
    // Introduced today: its cards wait for tomorrow.
    expect(await kanjiReviewCount(db, dict, dayStart, dayEnd, now)).toEqual({ due: 0, introduced: 1 });
    // The batch counts as their first review, as a page does for a word's cards.
    // A card per reading (Mikita, 21 Dec): よ and よる are two.
    const cards = await db
      .prepare("SELECT vector, reading, due, fsrs FROM kanji_cards WHERE literal = '夜' ORDER BY vector, reading")
      .all<{ vector: string; reading: string; due: string; fsrs: string }>();
    expect(cards.results.map((c) => [c.vector, c.reading, c.due, (JSON.parse(c.fsrs) as { reps: number }).reps])).toEqual(
      [
        ['kun', 'よ'],
        ['kun', 'よる'],
        ['meaning', ''],
        ['writing', ''],
      ].map(([vector, reading]) => [vector, reading, dayEnd.toISOString(), 1]),
    );

    const tomorrow = { start: dayEnd, end: new Date(dayEnd.getTime() + DAY), now: new Date(now.getTime() + DAY) };
    const queue = await kanjiReviewQueue(db, dict, tomorrow.start, tomorrow.end, tomorrow.now);
    expect(queue.total).toBe(1);
    const [yoru] = queue.items;
    expect(yoru.literal).toBe('夜');
    // よる (夜) and よ (夜明け): no on reading, so no on side.
    expect(yoru.readings).toEqual({ on: [], kun: ['よ', 'よる'] });
    // Its first day asks meaning and each kun reading, each in a word that reads 夜 so; writing another day.
    expect(yoru.cards.map((c) => [c.vector, c.reading, c.word?.kanji ?? null])).toEqual([
      ['meaning', '', null],
      ['kun', 'よ', '夜明け'],
      ['kun', 'よる', '夜'],
    ]);
    expect(yoru.words.map((w) => w.kanji)).toEqual(['夜', '夜明け']);
    expect(yoru.entry.meanings).toContain('night');
    expect(yoru.cards[0].intervals.good).toBeGreaterThan(0);
  });

  it('grades each side on its own, once, and a kanji done for the day leaves the queue', async () => {
    const { db, dict } = await setUp();
    await repo.setKanjiIntroduced(db, ['夜'], true, new Date(now.getTime() - DAY));
    const [yoru] = (await kanjiReviewQueue(db, dict, dayStart, dayEnd, now)).items;
    const [meaning, kun, kun2] = yoru.cards;
    const graded = await submitKanjiReview(db, { cardId: meaning.cardId, rating: Rating.Again, answer: null, correct: null, durationMs: 900, due: meaning.due }, now);
    expect(new Date(graded.due).getTime()).toBeGreaterThan(now.getTime());
    // The same answer again (a retry after a lost reply) changes nothing.
    expect(await submitKanjiReview(db, { cardId: meaning.cardId, rating: Rating.Again, answer: null, correct: null, durationMs: 900, due: meaning.due }, now)).toEqual(graded);
    await submitKanjiReview(db, { cardId: kun.cardId, rating: Rating.Good, answer: 'よあけ', correct: true, durationMs: 3000, due: kun.due }, now);
    // Easy after looking at the word's meaning counts as Hard.
    expect((await submitKanjiReview(db, { cardId: kun2.cardId, rating: Rating.Easy, hintUsed: true, answer: 'よる', correct: true, durationMs: 3000, due: kun2.due }, now)).rating).toBe(Rating.Hard);
    const log = await db.prepare('SELECT vector, reading, rating, answer, correct FROM kanji_review_log ORDER BY id').all();
    expect(log.results).toEqual([
      { vector: 'meaning', reading: '', rating: Rating.Again, answer: null, correct: null },
      { vector: 'kun', reading: 'よ', rating: Rating.Good, answer: 'よあけ', correct: 1 },
      { vector: 'kun', reading: 'よる', rating: Rating.Hard, answer: 'よる', correct: 1 },
    ]);
    // Again brings the meaning back tomorrow, not today: today's retries are practice. Writing, still due, waits for a day of its own.
    expect((await kanjiReviewQueue(db, dict, dayStart, dayEnd, now)).total).toBe(0);
    const tomorrow = await kanjiReviewQueue(db, dict, dayEnd, new Date(dayEnd.getTime() + DAY), new Date(now.getTime() + DAY));
    expect(tomorrow.items[0].cards.map((c) => c.vector)).toEqual(['writing']);
    await expect(submitKanjiReview(db, { cardId: 999, rating: Rating.Good, answer: null, correct: null, durationMs: null, due: null }, now)).rejects.toThrow('not found');
  });

  it('counts a kanji started today toward the day’s new kanji, and keeps asking its other sides', async () => {
    const { db, dict } = await setUp();
    // 明 (L2) and 夜 (L10), one new kanji a day.
    await repo.setKanjiIntroduced(db, ['夜', '明'], true, new Date(now.getTime() - DAY));
    let queue = await kanjiReviewQueue(db, dict, dayStart, dayEnd, now, 1);
    expect(queue.items.map((k) => k.literal)).toEqual(['明']);
    const [meaning] = queue.items[0].cards;
    await submitKanjiReview(db, { cardId: meaning.cardId, rating: Rating.Good, answer: null, correct: null, durationMs: null, due: meaning.due }, now);
    // 明 is started: its other side (its kun あ.ける from 夜明け) is still asked today, and there's no room for 夜.
    queue = await kanjiReviewQueue(db, dict, dayStart, dayEnd, now, 1);
    expect(queue.items.map((k) => [k.literal, k.cards.map((c) => c.vector)])).toEqual([['明', ['kun']]]);
    // Tomorrow 夜 starts.
    const next = await kanjiReviewQueue(db, dict, dayEnd, new Date(dayEnd.getTime() + DAY), new Date(now.getTime() + DAY), 1);
    expect(next.items.map((k) => k.literal)).toContain('夜');
  });

  it('gives a side’s first gaps 1, 2, 4 days as a word’s, the batch counting as its first review', async () => {
    const { db, dict } = await setUp();
    await repo.setKanjiIntroduced(db, ['夜'], true, new Date(now.getTime() - DAY));
    const [meaning] = (await kanjiReviewQueue(db, dict, dayStart, dayEnd, now)).items[0].cards.filter((c) => c.vector === 'meaning');
    expect(meaning.intervals.good).toBeLessThanOrEqual(2);
    const { due } = await submitKanjiReview(db, { cardId: meaning.cardId, rating: Rating.Good, answer: null, correct: null, durationMs: null, due: meaning.due }, now);
    expect((new Date(due).getTime() - now.getTime()) / DAY).toBeLessThanOrEqual(2);
  });

  it('starts a kanji introduced again today tomorrow, though its cards are older', async () => {
    const { db, dict } = await setUp();
    await repo.setKanjiIntroduced(db, ['夜'], true, new Date(now.getTime() - DAY));
    expect((await kanjiReviewCount(db, dict, dayStart, dayEnd, now)).due).toBe(1);
    await repo.setKanjiIntroduced(db, ['夜'], false, now);
    await repo.setKanjiIntroduced(db, ['夜'], true, now);
    expect(await kanjiReviewCount(db, dict, dayStart, dayEnd, now)).toEqual({ due: 0, introduced: 1 });
  });

  it('asks a reading switched on by hand, and not one switched off, and the kanji page says why', async () => {
    const { db, dict } = await setUp();
    await repo.setKanjiIntroduced(db, ['夜'], true, new Date(now.getTime() - DAY));
    let info = (await kanjiReviewInfo(db, dict, '夜'))!;
    expect(info).toMatchObject({ introduced: true, used: ['よ', 'よる'], byHand: {}, readings: { on: [], kun: ['よ', 'よる'] } });
    // Cards are made when review needs them; until then each side is new.
    expect(info.cards).toEqual(
      [
        ['writing', ''],
        ['meaning', ''],
        ['kun', 'よ'],
        ['kun', 'よる'],
      ].map(([vector, reading]) => ({ vector, reading, due: null, reviewed: false })),
    );

    info = await setKanjiReading(db, dict, '夜', { reading: 'ヤ', asked: true }, now);
    info = await setKanjiReading(db, dict, '夜', { reading: 'よ', asked: false }, now);
    expect(info.readings).toEqual({ on: ['ヤ'], kun: ['よる'] });
    expect(info.byHand).toEqual({ ヤ: true, よ: false });
    const [yoru] = (await kanjiReviewQueue(db, dict, dayStart, dayEnd, now)).items;
    // ヤ, switched on by hand, has no word of yours: it's asked on its own.
    expect(yoru.cards.map((c) => [c.vector, c.reading, c.word?.kanji ?? null])).toEqual([
      ['meaning', '', null],
      ['on', 'ヤ', null],
      ['kun', 'よる', '夜'],
    ]);
    expect((await kanjiReviewInfo(db, dict, '夜'))!.cards.map((c) => c.vector)).toEqual(['writing', 'meaning', 'on', 'kun']);

    // Back to following the words: the on side has no reading, so it isn't asked (its card stays).
    info = await setKanjiReading(db, dict, '夜', { reading: 'ヤ', asked: null }, now);
    expect(info.readings.on).toEqual([]);
    expect(info.cards.map((c) => c.vector)).toEqual(['writing', 'meaning', 'kun']);
    expect((await kanjiReviewQueue(db, dict, dayStart, dayEnd, now)).items[0].cards.map((c) => c.reading)).toEqual(['', 'よる']);

    await expect(setKanjiReading(db, dict, '夜', { reading: 'ヨウ', asked: true }, now)).rejects.toThrow("one of 夜's readings");
    await expect(setKanjiReading(db, dict, '夜', { reading: 'ヤ', asked: 'yes' }, now)).rejects.toThrow('true, false or null');
    await expect(setKanjiReading(db, dict, '構', { reading: 'コウ', asked: true }, now)).resolves.toMatchObject({ introduced: false, readings: { on: ['コウ'] } });
  });

  it('starts each reading’s card from its kind’s card from before readings had their own', async () => {
    const { db, dict } = await setUp();
    await repo.setKanjiIntroduced(db, ['夜'], true, new Date(now.getTime() - DAY));
    // A kun card as 0015 leaves it (reading ''), next due in ten days.
    const later = new Date(now.getTime() + 10 * DAY).toISOString();
    const old = { ...graduate(now, now), due: later, reps: 4 };
    await db
      .prepare("INSERT INTO kanji_cards (literal, vector, reading, due, state, lapses, fsrs, created_at) VALUES ('夜', 'kun', '', ?, ?, 0, ?, ?)")
      .bind(later, old.state, JSON.stringify(old), now.toISOString())
      .run();
    const [yoru] = (await kanjiReviewQueue(db, dict, dayStart, dayEnd, now)).items;
    // Its readings go on from it: not due today; the old card itself is no longer asked.
    expect(yoru.cards.map((c) => c.vector)).toEqual(['meaning']);
    const kun = await db.prepare("SELECT reading, due FROM kanji_cards WHERE literal = '夜' AND vector = 'kun' ORDER BY reading").all();
    expect(kun.results).toEqual([
      { reading: '', due: later },
      { reading: 'よ', due: later },
      { reading: 'よる', due: later },
    ]);
  });

  it('counts the old card’s history for the readings carried on from it, and starts a reading added later fresh', async () => {
    const { db, dict, vocab } = await setUp();
    await repo.setKanjiIntroduced(db, ['夜'], true, new Date(now.getTime() - 20 * DAY));
    // An old kun card (reading ''), graded and due in ten days; and an old on card, unasked since 夜 lost its on reading.
    const later = new Date(now.getTime() + 10 * DAY).toISOString();
    const old = { ...graduate(now, now), due: later, reps: 4 };
    await db
      .prepare("INSERT INTO kanji_cards (literal, vector, reading, due, state, lapses, fsrs, created_at) VALUES ('夜', 'on', '', ?, ?, 0, ?, ?)")
      .bind(later, old.state, JSON.stringify(old), now.toISOString())
      .run();
    const { meta } = await db
      .prepare("INSERT INTO kanji_cards (literal, vector, reading, due, state, lapses, fsrs, created_at) VALUES ('夜', 'kun', '', ?, ?, 0, ?, ?)")
      .bind(later, old.state, JSON.stringify(old), now.toISOString())
      .run();
    await db
      .prepare("INSERT INTO kanji_review_log (card_id, literal, vector, rating, state_before, reviewed_at) VALUES (?, '夜', 'kun', 3, 2, ?)")
      .bind(meta.last_row_id, new Date(now.getTime() - 5 * DAY).toISOString())
      .run();
    await kanjiReviewQueue(db, dict, dayStart, dayEnd, now);
    // The kanji page shows when each comes back, not "new".
    const info = (await kanjiReviewInfo(db, dict, '夜'))!;
    expect(info.cards.filter((c) => c.vector === 'kun').map((c) => [c.reading, c.reviewed, c.due])).toEqual([
      ['よ', true, later],
      ['よる', true, later],
    ]);

    // Months later a word brings a reading of its own (夜 read ヤ in 今夜): its card starts as any new card does, not from the old on card.
    await repo.importWords(db, parseRenshuuExport('今夜/こんや - tonight').words, vocab.id, now);
    await lookUpWords(db, dict);
    await setKanjiReading(db, dict, '夜', { reading: 'ヤ', asked: true }, now);
    await kanjiReviewQueue(db, dict, dayStart, dayEnd, now);
    const ya = await db.prepare("SELECT due, carried_from, fsrs FROM kanji_cards WHERE literal = '夜' AND vector = 'on' AND reading = 'ヤ'").first<{ due: string; carried_from: number | null; fsrs: string }>();
    expect(ya).toMatchObject({ due: now.toISOString(), carried_from: null });
    expect((JSON.parse(ya!.fsrs) as { reps: number }).reps).toBe(1);
    // A kun reading added later starts fresh too, though the old kun card is still there.
    await setKanjiReading(db, dict, '夜', { reading: 'よ', asked: false }, now);
    await db.prepare("DELETE FROM kanji_cards WHERE literal = '夜' AND reading = 'よ'").run();
    await setKanjiReading(db, dict, '夜', { reading: 'よ', asked: null }, now);
    await kanjiReviewQueue(db, dict, dayStart, dayEnd, now);
    expect(await db.prepare("SELECT due, carried_from FROM kanji_cards WHERE literal = '夜' AND reading = 'よ'").first()).toEqual({ due: now.toISOString(), carried_from: null });
  });

  it('asks a reading in a word you learned first, one from another list too, the others only while none fits', async () => {
    const { db, dict, vocab } = await setUp();
    await repo.importWords(db, parseRenshuuExport('夜中/よなか - midnight').words, vocab.id, now);
    const other = await repo.createList(db, 'Reading words', now);
    await repo.importWords(db, parseRenshuuExport('夜空/よぞら - night sky').words, other.id, now);
    await lookUpWords(db, dict);
    await repo.setKanjiIntroduced(db, ['夜'], true, new Date(now.getTime() - DAY));
    const wordsFor = async (reading: string) => {
      const [yoru] = (await kanjiReviewQueue(db, dict, dayStart, dayEnd, now)).items;
      return yoru.cards.find((c) => c.reading === reading)?.word?.kanji ?? null;
    };
    // None learned yet: a lesson word (夜空 isn't one, and isn't in review).
    expect(['夜明け', '夜中']).toContain(await wordsFor('よ'));
    // 夜空, from another list, learned: it reads 夜 as よ, so よ is asked in it.
    const id = async (kanji: string) => (await db.prepare('SELECT id FROM words WHERE kanji = ?').bind(kanji).first<{ id: number }>())!.id;
    await repo.triageAnswer(db, await id('夜空'), 'known', now);
    expect(await wordsFor('よ')).toBe('夜空');
    // よる has no learned word: still asked, in 夜.
    expect(await wordsFor('よる')).toBe('夜');
  });

  it('asks a reading in the next of your words each time it is graded', async () => {
    const { db, dict, vocab } = await setUp();
    await repo.importWords(db, parseRenshuuExport('夜中/よなか - midnight').words, vocab.id, now);
    await lookUpWords(db, dict);
    await repo.setKanjiIntroduced(db, ['夜'], true, new Date(now.getTime() - DAY));
    // Day after day, every side asked graded Good, until よ has been read three times.
    const shown: string[] = [];
    for (let day = 0; shown.length < 3 && day < 365; day++) {
      const start = new Date(dayStart.getTime() + day * DAY);
      const at = new Date(now.getTime() + day * DAY);
      for (const item of (await kanjiReviewQueue(db, dict, start, new Date(start.getTime() + DAY), at)).items) {
        for (const c of item.cards) {
          if (c.reading === 'よ') shown.push(c.word!.kanji);
          await submitKanjiReview(db, { cardId: c.cardId, rating: Rating.Good, answer: null, correct: null, durationMs: 1000, due: c.due }, at);
        }
      }
    }
    expect(shown).toHaveLength(3);
    expect(new Set(shown.slice(0, 2)).size).toBe(2);
    expect(shown[2]).toBe(shown[0]);
  });

  it('leaves out a kanji taken back out of the introduced ones', async () => {
    const { db, dict } = await setUp();
    await repo.setKanjiIntroduced(db, ['夜'], true, new Date(now.getTime() - DAY));
    expect((await kanjiReviewCount(db, dict, dayStart, dayEnd, now)).due).toBe(1);
    await repo.setKanjiIntroduced(db, ['夜'], false, now);
    expect(await kanjiReviewCount(db, dict, dayStart, dayEnd, now)).toEqual({ due: 0, introduced: 0 });
  });
});

describe('migration 0015 over existing kanji cards', () => {
  it('keeps each card, its id and its history, the on and kun cards with reading \'\'', async () => {
    const db = createTestDb('0015');
    const now = '2026-12-20T10:00:00Z';
    await db
      .prepare("INSERT INTO kanji_cards (id, literal, vector, due, state, lapses, fsrs, created_at) VALUES (7, '明', 'kun', ?, 2, 1, '{}', ?), (8, '明', 'meaning', ?, 2, 0, '{}', ?)")
      .bind(now, now, now, now)
      .run();
    await db.prepare("INSERT INTO kanji_review_log (card_id, literal, vector, rating, state_before, reviewed_at) VALUES (7, '明', 'kun', 3, 2, ?)").bind(now).run();
    // D1 runs a migration as one transaction, which defer_foreign_keys needs to rebuild the table.
    await db.exec(`BEGIN; ${readFileSync(join(import.meta.dirname, '..', 'migrations', '0015_kanji_reading_cards.sql'), 'utf8')}; COMMIT;`);
    expect((await db.prepare('SELECT id, vector, reading, lapses, carried_from FROM kanji_cards ORDER BY id').all()).results).toEqual([
      { id: 7, vector: 'kun', reading: '', lapses: 1, carried_from: null },
      { id: 8, vector: 'meaning', reading: '', lapses: 0, carried_from: null },
    ]);
    expect((await db.prepare('SELECT card_id, reading FROM kanji_review_log').all()).results).toEqual([{ card_id: 7, reading: '' }]);
  });
});
