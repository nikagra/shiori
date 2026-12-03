import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  gradeLabel,
  kanjiChunkSql,
  kunReading,
  kunWord,
  radicalChar,
  toKanjiChunks,
  toKanjiEntry,
  type KanjiEntry,
  type Kanjidic2Character,
  type Kradfile,
} from '../shared/kanjiEntry';
import { headPair, kanjiQuery } from '../shared/dictionary';
import { parseRenshuuExport } from '../shared/renshuu';
import * as repo from '../worker/db';
import { kanjiEntries, wordsStartingWith } from '../worker/dict';
import { createDictDb, createTestDb } from './d1';

const fixture = (name: string) => JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8'));
const kanjidic = fixture('kanjidic2_sample.json') as { characters: Kanjidic2Character[] };
const kradfile = fixture('kradfile_sample.json') as Kradfile;
const raw = (literal: string) => kanjidic.characters.find((c) => c.literal === literal)!;
const now = new Date('2026-12-03T10:00:00Z');

describe('building kanji entries', () => {
  it('keeps the English meanings, the readings, strokes, radical, grade, frequency and parts', () => {
    expect(toKanjiEntry(raw('構'), kradfile.kanji['構'])).toEqual({
      literal: '構',
      meanings: ['posture', 'stance', 'appearance', 'build', 'set up'],
      on: ['コウ'],
      kun: ['かま.える', 'かま.う'],
      strokes: 14,
      radical: 75,
      grade: 5,
      freq: 316,
      parts: ['木', '冂', '一', '十'],
    } satisfies KanjiEntry);
  });

  it("shows KRADFILE's stand-in parts as they look, and no parts for a kanji that is its own part", () => {
    expect(toKanjiEntry(raw('夜'), kradfile.kanji['夜']).parts).toEqual(['亻', '夕', '亠']);
    expect(toKanjiEntry(raw('食'), kradfile.kanji['食'])).not.toHaveProperty('parts');
  });

  it('leaves out what a kanji has none of', () => {
    expect(toKanjiEntry(raw('〇'))).toEqual({ literal: '〇', meanings: [], on: [], kun: [], strokes: 1, radical: 0 });
    expect(toKanjiEntry(raw('校'), []).kun).toEqual([]);
    expect(toKanjiEntry(raw('校'), [])).not.toHaveProperty('parts');
  });

  it('loads in chunks, most used kanji first, and loads a chunk again without doubling it', () => {
    const entries = kanjidic.characters.map((c) => toKanjiEntry(c, kradfile.kanji[c.literal]));
    const chunks = toKanjiChunks(entries, 4);
    expect(chunks.map((c) => c.name)).toEqual(['k001', 'k002', 'k003']);
    expect(chunks[0].kanji.map((k) => k.literal)).toEqual(['日', '本', '学', '明']);
    // No frequency: after the ones with one.
    expect(chunks.at(-1)!.kanji.at(-1)!.literal).toBe('〇');

    const db = new DatabaseSync(':memory:');
    db.exec(readFileSync(join(import.meta.dirname, '..', 'dict-migrations', '0001_dictionary.sql'), 'utf8'));
    db.exec(readFileSync(join(import.meta.dirname, '..', 'dict-migrations', '0002_kanji.sql'), 'utf8'));
    const sql = kanjiChunkSql(chunks[0], "KANJIDIC2 'test'", 5);
    db.exec(sql);
    db.exec(sql);
    expect(db.prepare('SELECT COUNT(*) AS n FROM kanji').get()).toEqual({ n: 4 });
    expect(db.prepare("SELECT key, value FROM meta ORDER BY key").all()).toEqual([
      { key: 'chunks', value: '5' },
      { key: 'kanji_version', value: "KANJIDIC2 'test'" },
      { key: 'loaded:k001', value: '4' },
    ]);
  });
});

describe('reading a kanji entry', () => {
  it('shows the classical radical as the kanji it stands for', () => {
    expect(radicalChar(75)).toBe('木');
    expect(radicalChar(72)).toBe('日');
    expect(radicalChar(184)).toBe('食');
    expect(radicalChar(0)).toBe('');
    expect(radicalChar(215)).toBe('');
  });

  it('turns a kun reading into its word', () => {
    expect(kunWord('構', 'かま.える')).toBe('構える');
    expect(kunWord('明', '-あ.け')).toBe('明け');
    expect(kunWord('日', '-び')).toBe('日');
    expect(kunWord('物', 'もの-')).toBe('物');
    expect(kunReading('かま.える')).toBe('かまえる');
    expect(kunReading('-あ.け')).toBe('あけ');
  });

  it('says what a grade means', () => {
    expect(gradeLabel(5)).toBe('Jōyō kanji, taught in grade 5');
    expect(gradeLabel(8)).toBe('Jōyō kanji, taught in secondary school');
    expect(gradeLabel(9)).toBe('Jinmeiyō kanji (used in names)');
    expect(gradeLabel(undefined)).toBeNull();
  });

  it('reads #kanji in a search', () => {
    expect(kanjiQuery('構 #kanji')).toEqual({ kanji: '構', only: true });
    expect(kanjiQuery('#Kanji 構える')).toEqual({ kanji: '構', only: true });
    expect(kanjiQuery('食べ物')).toEqual({ kanji: '食物', only: false });
    expect(kanjiQuery('たべる')).toEqual({ kanji: '', only: false });
    expect(kanjiQuery('#kanjis')).toEqual({ kanji: '', only: false });
  });
});

describe('kanji in the dictionary database', () => {
  let dict: D1Database;
  beforeEach(() => {
    dict = createDictDb();
  });

  it('finds kanji entries in the order asked, leaving out ones it lacks', async () => {
    expect((await kanjiEntries(dict, ['物', '食', '物', '猫'])).map((k) => k.literal)).toEqual(['物', '食']);
    expect(await kanjiEntries(dict, [])).toEqual([]);
    // Not loaded yet: none.
    expect(await kanjiEntries(createDictDb(1000, Infinity, false), ['食'])).toEqual([]);
  });

  it('finds dictionary words starting with a kanji, common words first', async () => {
    const heads = (await wordsStartingWith(dict, '食')).map((e) => headPair(e)[0]);
    expect(heads).toEqual(['食べる', '食べ物']);
    expect((await wordsStartingWith(dict, '構')).map((e) => headPair(e)[0])).toEqual(['構う']);
    expect(await wordsStartingWith(dict, '鬱')).toEqual([]);
  });
});

describe('your words and kanji', () => {
  let db: D1Database;
  const MANGA = 1;
  beforeEach(() => {
    db = createTestDb();
  });

  it('lists your words written with a kanji, learned first', async () => {
    const words = parseRenshuuExport('食べ物/たべもの - food\n夜食/やしょく - late-night meal\n夜/よる - night').words;
    await repo.importWords(db, words, MANGA, now);
    const yashoku = (await repo.listWords(db, MANGA)).find((w) => w.kana === 'やしょく')!;
    await db.prepare("UPDATE words SET status = 'graduated' WHERE id = ?").bind(yashoku.id).run();
    expect((await repo.wordsWithKanji(db, '食')).map((w) => [w.kanji, w.status, w.listName])).toEqual([
      ['夜食', 'graduated', 'Manga'],
      ['食べ物', 'unverified', 'Manga'],
    ]);
    expect(await repo.wordsWithKanji(db, '構')).toEqual([]);
  });

  it('keeps a memory hook per kanji, and clears it when blank', async () => {
    expect(await repo.kanjiHook(db, '構')).toBeNull();
    expect(await repo.setKanjiHook(db, '構', '  a tree with a frame  ', now)).toBe('a tree with a frame');
    expect(await repo.kanjiHook(db, '構')).toBe('a tree with a frame');
    expect(await repo.setKanjiHook(db, '構', '', now)).toBeNull();
    expect(await repo.kanjiHook(db, '構')).toBeNull();
    await expect(repo.setKanjiHook(db, '構', 5, now)).rejects.toThrow('hook must be text');
    await expect(repo.setKanjiHook(db, '構', 'x'.repeat(301), now)).rejects.toThrow('at most 300');
  });

  it('takes exactly one kanji from the address', () => {
    expect(repo.kanjiParam('構')).toBe('構');
    for (const bad of [undefined, '', 'か', '構う', 'a']) expect(() => repo.kanjiParam(bad)).toThrow('not a kanji');
  });
});
