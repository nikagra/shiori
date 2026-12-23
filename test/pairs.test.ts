import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { backupToSql, parseBackup, type Backup } from '../shared/backup';
import { MY_PAIRS_SEED } from '../shared/pairSeed';
import { MY_PAIRS_SENTENCES } from '../shared/pairSentences';
import { rubyText } from '../shared/furigana';
import { answerKana, checkCell, testable } from '../shared/pairTest';
import { BLANK, pairKana, pairMeaning, pairText, sameWord, sentencesOf, type PairInput } from '../shared/pairs';
import * as repo from '../worker/db';
import * as pairs from '../worker/pairs';
import { createTestDb } from './d1';

const now = new Date('2026-12-19T10:00:00Z');
const root = join(import.meta.dirname, '..');

/** 盛り上がる・盛り上げる with one test sentence a side, in set `set`. */
const moriageru = (set: number): PairInput => ({
  kind: 'transitivity',
  first: { kanji: '盛り上がる', kana: 'もりあがる', seq: null, meaning: 'to get lively' },
  second: { kanji: '盛り上げる', kana: 'もりあげる', seq: null, meaning: 'to liven up' },
  hook: null,
  sentences: [
    { side: 'second', sentence: '友達の誕生日会を＿＿。', hint: 'warm up', answer: '盛り上げる' },
    { side: 'first', sentence: '日本語の授業が＿＿。', hint: 'was excited', answer: '盛り上がった' },
  ],
  sets: [set],
});

/** The forms the starting sentences ask for, from a verb's kana: as a godan verb, and as an ichidan one where it could be. */
function forms(kana: string): string[] {
  const all = (stem: string, nai: string, te: string) => [
    kana, stem, te, te.replace(/て$/, 'た').replace(/で$/, 'だ'), `${te}くれた`, `${te}こない`, `${nai}ない`, `${nai}ないで`, `${stem}たい`, `${stem}ましょう`,
  ];
  const base = kana.slice(0, -1);
  if (kana.endsWith('する')) {
    const suru = kana.slice(0, -2) + 'し';
    return all(suru, suru, `${suru}て`);
  }
  const godan: Record<string, [nai: string, stem: string, te: string]> = {
    う: ['わ', 'い', 'って'], つ: ['た', 'ち', 'って'], る: ['ら', 'り', 'って'], む: ['ま', 'み', 'んで'], ぶ: ['ば', 'び', 'んで'], く: ['か', 'き', 'いて'], す: ['さ', 'し', 'して'],
  };
  const [nai, stem, te] = godan[kana.slice(-1)];
  const list = all(base + stem, base + nai, base + te);
  return /[いきしちにひみりぎじびえけせてねへめれげぜでべ]る$/.test(kana) ? [...list, ...all(base, base, `${base}て`)] : list;
}

describe('pairs', () => {
  let db: D1Database;
  beforeEach(() => {
    db = createTestDb();
  });

  it('start with Mikita’s 53 pairs, jidoushi first, as the migration makes them', async () => {
    const migration = readFileSync(join(root, 'migrations', '0014_pairs.sql'), 'utf8');
    expect(migration.trimEnd().endsWith(MY_PAIRS_SEED)).toBe(true);
    expect(await pairs.listSets(db)).toEqual([{ id: 1, name: 'My pairs', count: 53 }]);
    const mine = await pairs.getSet(db, 1);
    expect(mine.pairs.slice(0, 3).map(pairText)).toEqual(['並ぶ・並べる', '生まれる・生む', '入る・入れる']);
    expect(pairKana(mine.pairs[11])).toBe('あく・あける');
    expect(pairMeaning(mine.pairs[2])).toBe('to enter ・ to put in');
    // 止める is two dictionary entries: とめる after 止まる, やめる after 止む.
    const tomeru = mine.pairs.find((p) => pairText(p) === '止まる・止める')!;
    const yameru = mine.pairs.find((p) => pairText(p) === '止む・止める')!;
    expect([tomeru.second.kana, yameru.second.kana]).toEqual(['とめる', 'やめる']);
    expect(tomeru.second.seq).not.toBe(yameru.second.seq);
    expect(mine.pairs.every((p) => p.kind === 'transitivity' && p.first.seq && p.second.seq && p.sets[0] === 1)).toBe(true);
  });

  it('are made in a set with their sentences, in your order of sides', async () => {
    const set = await pairs.createSet(db, { name: ' L1・L2   自他動詞 ' }, now);
    const p = await pairs.createPair(db, moriageru(set.id), now);
    expect(p).toMatchObject({ kind: 'transitivity', first: { kana: 'もりあがる' }, second: { kana: 'もりあげる' }, sets: [set.id] });
    expect(sentencesOf(p, 'first')).toEqual([{ side: 'first', sentence: '日本語の授業が＿＿。', hint: 'was excited', answer: '盛り上がった' }]);
    expect(p.sentences.map((s) => s.side)).toEqual(['second', 'first']);
    expect(await pairs.getSet(db, set.id)).toMatchObject({ name: 'L1・L2 自他動詞', count: 1, pairs: [{ id: p.id }] });
  });

  it('refuse what doesn’t fit, and a pair you have already', async () => {
    const set = (await pairs.createSet(db, { name: 'Test' }, now)).id;
    const ok = moriageru(set);
    await pairs.createPair(db, ok, now);
    await expect(pairs.createPair(db, ok, now)).rejects.toMatchObject({ status: 409, message: 'you have 盛り上がる・盛り上げる already' });
    // The same words the other way round are another pair.
    await expect(pairs.createPair(db, { ...ok, first: ok.second, second: ok.first }, now)).resolves.toBeTruthy();
    await expect(pairs.createPair(db, { ...ok, second: ok.first }, now)).rejects.toThrow('a pair needs two different words');
    await expect(pairs.createPair(db, { ...ok, kind: 'other' as never }, now)).rejects.toThrow(/kind must be one of/);
    await expect(pairs.createPair(db, { ...ok, sets: [] }, now)).rejects.toThrow('sets must list one or more set ids');
    await expect(pairs.createPair(db, { ...ok, sets: [999] }, now)).rejects.toThrow('pair set not found');
    await expect(pairs.createPair(db, { ...ok, first: { ...ok.first, kana: ' ' } }, now)).rejects.toThrow(/kana can't be empty/);
    await expect(pairs.createPair(db, { ...ok, first: { ...ok.first, meaning: '' } }, now)).rejects.toThrow(/meaning can't be empty/);
    await expect(pairs.createPair(db, { ...ok, sentences: [{ side: 'first', sentence: '授業が盛り上がった。', hint: null, answer: 'x' }] }, now)).rejects.toThrow(
      'a sentence needs ＿＿ where the verb goes',
    );
    await expect(pairs.createPair(db, { ...ok, sentences: [{ side: 'third' as never, sentence: '＿＿', hint: null, answer: 'x' }] }, now)).rejects.toThrow(
      'a sentence side must be first or second',
    );
    await expect(pairs.createSet(db, { name: 'Test' }, now)).rejects.toMatchObject({ status: 409 });
  });

  it('change as a whole: words, sentences and sets', async () => {
    const a = (await pairs.createSet(db, { name: 'A' }, now)).id;
    const b = (await pairs.createSet(db, { name: 'B' }, now)).id;
    const p = await pairs.createPair(db, moriageru(a), now);
    const changed = await pairs.updatePair(db, p.id, { ...moriageru(b), hook: 'もり: a heap that rises', sentences: [] }, now);
    expect(changed).toMatchObject({ hook: 'もり: a heap that rises', sentences: [], sets: [b] });
    expect((await pairs.getSet(db, a)).count).toBe(0);
    // In both sets now: it joins the end of the one it wasn't in.
    expect((await pairs.updatePair(db, p.id, { ...moriageru(a), sets: [b, a] }, now)).sets).toEqual([a, b]);
    await expect(pairs.updatePair(db, 999, moriageru(a), now)).rejects.toThrow('pair not found');
  });

  it('go with their set only when no other set has them', async () => {
    const a = (await pairs.createSet(db, { name: 'A' }, now)).id;
    const b = (await pairs.createSet(db, { name: 'B' }, now)).id;
    const shared = await pairs.createPair(db, { ...moriageru(a), sets: [a, b] }, now);
    const only = await pairs.createPair(db, { ...moriageru(a), first: { kanji: '貸す', kana: 'かす', seq: null, meaning: 'to lend' }, second: { kanji: '借りる', kana: 'かりる', seq: null, meaning: 'to borrow' }, kind: 'direction' }, now);
    expect(await pairs.deleteSet(db, a)).toEqual({ pairsDeleted: 1 });
    expect((await pairs.getPair(db, shared.id)).sets).toEqual([b]);
    await expect(pairs.getPair(db, only.id)).rejects.toThrow('pair not found');
    await pairs.deletePair(db, shared.id);
    expect((await pairs.getSet(db, b)).pairs).toEqual([]);
    await pairs.renameSet(db, b, { name: 'B2' }, now);
    expect((await pairs.listSets(db)).map((s) => s.name)).toEqual(['My pairs', 'B2']);
  });

  it('are found from either of their words, by dictionary entry or by spelling', async () => {
    const mine = await pairs.getSet(db, 1);
    const akeru = mine.pairs.find((p) => pairText(p) === '開く・開ける')!;
    expect(await pairs.pairsOfWord(db, { seq: akeru.second.seq, kanji: '開ける', kana: 'あける' })).toEqual([
      { id: akeru.id, kind: 'transitivity', text: '開く・開ける', side: 'second' },
    ]);
    // Another entry read あける (明ける) isn't in it; a word without an entry matches by spelling.
    expect(await pairs.pairsOfWord(db, { seq: 1, kanji: '開ける', kana: 'あける' })).toEqual([]);
    expect((await pairs.pairsOfWord(db, { seq: null, kanji: '開ける', kana: 'あける' })).map((r) => r.id)).toEqual([akeru.id]);
    // 止める (とめる) is in one pair, 止める (やめる) in another.
    expect((await pairs.pairsOfWord(db, { seq: null, kanji: '止める', kana: 'やめる' })).map((r) => r.text)).toEqual(['止む・止める']);
    expect(sameWord({ kanji: null, kana: 'する', seq: null, meaning: '' }, { kanji: '為る', kana: 'する', seq: null, meaning: '' })).toBe(false);
  });

  it('a backup from before pairs keeps the starting pairs; a later one brings its own', async () => {
    const set = (await pairs.createSet(db, { name: 'Mine' }, now)).id;
    await pairs.createPair(db, moriageru(set), now);
    const backup = await repo.exportAll(db, now);
    const restored = createTestDb();
    await restored.exec(backupToSql(parseBackup(JSON.stringify(backup))));
    expect((await pairs.listSets(restored)).map((s) => [s.name, s.count])).toEqual([
      ['My pairs', 53],
      ['Mine', 1],
    ]);
    const old = structuredClone(backup) as Backup;
    old.schema = '0013_kanji_tests';
    for (const t of ['pair_sets', 'pairs', 'pair_set_pairs', 'pair_sentences'] as const) delete (old.tables as Partial<Backup['tables']>)[t];
    for (const replace of [false, true]) {
      const target = createTestDb();
      await target.exec(backupToSql(parseBackup(JSON.stringify(old)), { replace }));
      expect(await pairs.listSets(target)).toEqual([{ id: 1, name: 'My pairs', count: 53 }]);
    }
  });

  it('have a test sentence a side, whose answer is a form of its verb', async () => {
    const migration = readFileSync(join(root, 'migrations', '0018_my_pairs_sentences.sql'), 'utf8');
    expect(migration.trimEnd().endsWith(MY_PAIRS_SENTENCES)).toBe(true);
    const mine = (await pairs.getSet(db, 1)).pairs;
    expect(mine.filter(testable)).toHaveLength(53);
    for (const p of mine) {
      expect(p.sentences.map((s) => s.side)).toEqual(['first', 'second']);
      for (const s of p.sentences) {
        expect(s.sentence.split(BLANK)).toHaveLength(2);
        const kana = answerKana(p[s.side], s.answer);
        expect(forms(p[s.side].kana)).toContain(kana);
        expect(checkCell(kana, p[s.side], s.answer)).toBe('right');
        // Every bracket is a reading, so none shows.
        expect(rubyText(s.sentence, new Set()).map((x) => x.text).join('')).not.toMatch(/[[\]]/);
      }
    }
  });

  it('keep sentences of your own when the starting ones are added', async () => {
    await db.exec("DELETE FROM pair_sentences; INSERT INTO pair_sentences (pair_id, side, sentence, answer, position) VALUES (1, 'first', '人が＿＿。', '並ぶ', 1); UPDATE pairs SET first_kanji = '産まれる' WHERE id = 2;");
    await db.exec(MY_PAIRS_SENTENCES);
    await db.exec(MY_PAIRS_SENTENCES);
    const mine = (await pairs.getSet(db, 1)).pairs;
    expect(mine[0].sentences.map((s) => s.answer)).toEqual(['並ぶ', '並べて']);
    expect(mine[1].sentences).toEqual([]);
    expect(mine[2].sentences).toHaveLength(2);
  });

  it('get their sentences when a backup from before them is restored', async () => {
    const old = structuredClone(await repo.exportAll(db, new Date())) as Backup;
    old.schema = '0017_pair_practice';
    old.tables.pair_sentences = [];
    for (const replace of [false, true]) {
      const target = createTestDb();
      await target.exec(backupToSql(parseBackup(JSON.stringify(old)), { replace }));
      expect((await pairs.getSet(target, 1)).pairs.filter(testable)).toHaveLength(53);
    }
  });

  it('are seeded again by a reset, as after the migrations', async () => {
    await pairs.deleteSet(db, 1);
    await repo.resetAll(db);
    expect((await pairs.getSet(db, 1)).count).toBe(53);
  });
});
