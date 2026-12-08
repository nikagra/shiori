import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  gradeLabel,
  kanjiChunkSql,
  kanjiSourcesVersion,
  kunReading,
  kunWord,
  radicalChar,
  readingsIn,
  toKanjiChunks,
  toKanjiEntry,
  type KanjiEntry,
  type Kanjidic2Character,
  type Kradfile,
} from '../shared/kanjiEntry';
import { headPair, kanjiQuery, readsAs } from '../shared/dictionary';
import { parseRenshuuExport } from '../shared/renshuu';
import { createCourse, linkWords, listCourses } from '../worker/kanjiCourses';
import * as repo from '../worker/db';
import { kanjiByReading, kanjiEntries, wordsStartingWith } from '../worker/dict';
import { kanjiTestData } from '../worker/kanjiTest';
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
    // KRADFILE's real stand-ins: 気 is 气 丶 ノ 乞, with 乞 meaning 𠂉.
    const as = (literal: string, krad: string[]) => toKanjiEntry({ ...raw('食'), literal }, krad).parts;
    expect(as('気', ['气', '丶', 'ノ', '乞'])).toEqual(['气', '丶', 'ノ', '𠂉']);
    expect(as('偶', ['化', '田', '冂', '厶', '禹'])).toEqual(['亻', '田', '冂', '厶', '禸']);
    // A stand-in's own entry lists itself for the part it stands for.
    expect(as('化', ['化', '匕'])).toEqual(['亻', '匕']);
    expect(as('刈', ['刈'])).toEqual(['刂']);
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
    const migrations = join(import.meta.dirname, '..', 'dict-migrations');
    for (const f of readdirSync(migrations).sort()) db.exec(readFileSync(join(migrations, f), 'utf8'));
    const sql = kanjiChunkSql(chunks[0], "KANJIDIC2 'test'", 3);
    db.exec(sql);
    db.exec(sql);
    expect(db.prepare('SELECT COUNT(*) AS n FROM kanji').get()).toEqual({ n: 4 });
    // Long chunks are split into statements D1 accepts (under 100 KB).
    const long = kanjiChunkSql({ name: 'k009', kanji: Array.from({ length: 400 }, (_, i) => ({ ...chunks[0].kanji[0], literal: String.fromCodePoint(0x4e00 + i), meanings: ['x'.repeat(200)] })) }, 'v', 9);
    const statements = long.split(/;\n/).filter((s) => s.startsWith('INSERT OR REPLACE INTO kanji'));
    expect(statements.length).toBeGreaterThan(1);
    for (const s of statements) expect(new TextEncoder().encode(s).length).toBeLessThan(100_000);
    expect(db.prepare("SELECT key, value FROM meta ORDER BY key").all()).toEqual([
      { key: 'kanji_chunks', value: '3' },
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

  it('names the kanji releases it was built from', () => {
    const asset = (name: string) => ({ repo: 'r', tag: 't', asset: name });
    expect(kanjiSourcesVersion({ kanjidic: asset('kanjidic2-en-1.json.zip'), kradfile: asset('kradfile-2.json.zip') })).toBe(
      'kanjidic2-en-1.json.zip + kradfile-2.json.zip',
    );
  });

  it('says what a grade means', () => {
    expect(gradeLabel(5)).toBe('Jōyō kanji, taught in grade 5');
    expect(gradeLabel(8)).toBe('Jōyō kanji, taught in secondary school');
    expect(gradeLabel(9)).toBe('Jinmeiyō kanji (used in names)');
    expect(gradeLabel(undefined)).toBeNull();
  });

  it('reads #kanji in a search', () => {
    expect(kanjiQuery('構 #kanji')).toEqual({ kanji: '構', only: true, reading: null });
    expect(kanjiQuery('#Kanji 構える')).toEqual({ kanji: '構', only: true, reading: null });
    expect(kanjiQuery('食べ物')).toEqual({ kanji: '食物', only: false, reading: null });
    expect(kanjiQuery('たべる')).toEqual({ kanji: '', only: false, reading: null });
    expect(kanjiQuery('#kanjis')).toEqual({ kanji: '', only: false, reading: null });
    // 々 and ヶ only repeat or shorten: no entry of their own.
    expect(kanjiQuery('人々 一ヶ月 #kanji')).toEqual({ kanji: '人一月', only: true, reading: null });
    // Without kanji, #kanji looks kanji up by reading: kana or romaji.
    for (const q of ['kou #kanji', 'こう #kanji', '#kanji コウ', 'KOU #Kanji']) expect(kanjiQuery(q).reading).toBe('こう');
    expect(kanjiQuery('#kanji').reading).toBeNull();
    expect(kanjiQuery('kou').reading).toBeNull();
  });

  it('knows a kanji by its on and kun readings', () => {
    const kamae = toKanjiEntry(raw('構'), []);
    for (const r of ['こう', 'かまえる', 'かま', 'かまう']) expect(readsAs(kamae, r), r).toBe(true);
    for (const r of ['かまえ', 'こ', 'え']) expect(readsAs(kamae, r), r).toBe(false);
    // -あ.け: the dash is where it joins.
    expect(readsAs(toKanjiEntry(raw('明'), []), 'あけ')).toBe(true);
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

  it('finds kanji by reading, most used first', async () => {
    expect(await kanjiByReading(dict, 'こう')).toMatchObject({ total: 2, kanji: [{ literal: '校' }, { literal: '構' }] });
    expect((await kanjiByReading(dict, 'よる')).kanji.map((k) => k.literal)).toEqual(['夜']);
    expect((await kanjiByReading(dict, 'かまえる')).kanji.map((k) => k.literal)).toEqual(['構']);
    expect(await kanjiByReading(dict, 'ぬえ')).toEqual({ total: 0, kanji: [] });
    expect(await kanjiByReading(createDictDb(1000, Infinity, false), 'こう')).toEqual({ total: 0, kanji: [] });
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
    expect(repo.kanjiParam('亻')).toBe('亻');
    for (const bad of [undefined, '', 'か', '構う', 'a', '々', 'ヶ']) expect(() => repo.kanjiParam(bad)).toThrow('not a kanji');
  });
});

describe('kanji test practice', () => {
  let db: D1Database;
  beforeEach(() => {
    db = createTestDb();
  });

  it('practises the first course, with words from its list or the kanji vocab list, and keeps what you choose', async () => {
    const sakura = (await listCourses(db))[0];
    expect(sakura.name).toBe('Sakura N4');
    expect(await repo.kanjiTestSettings(db)).toEqual({ courseId: sakura.id, listId: null, date: null });
    const vocab = await repo.createList(db, 'Sakura Kanji Vocab', now);
    expect(await repo.kanjiTestSettings(db)).toEqual({ courseId: sakura.id, listId: vocab.id, date: null });
    expect(await repo.setKanjiTestSettings(db, { date: '2026-12-16' }, now)).toEqual({ courseId: sakura.id, listId: vocab.id, date: '2026-12-16' });
    // Picking the list gives it to the course.
    expect(await repo.setKanjiTestSettings(db, { listId: 1 }, now)).toEqual({ courseId: sakura.id, listId: 1, date: '2026-12-16' });
    expect((await listCourses(db))[0].listId).toBe(1);
    const n3 = await createCourse(db, { name: 'N3 Somatome', listId: vocab.id }, now);
    expect(await repo.setKanjiTestSettings(db, { courseId: n3.id }, now)).toEqual({ courseId: n3.id, listId: vocab.id, date: '2026-12-16' });
    expect(await repo.kanjiTestSettings(db)).toEqual({ courseId: n3.id, listId: vocab.id, date: '2026-12-16' });
    await expect(repo.setKanjiTestSettings(db, { date: '16 Dec' }, now)).rejects.toThrow('date must be like');
    await expect(repo.setKanjiTestSettings(db, { listId: 999 }, now)).rejects.toThrow('not found');
    await expect(repo.setKanjiTestSettings(db, { courseId: 999 }, now)).rejects.toThrow('course not found');
    await expect(repo.setKanjiTestSettings(db, {}, now)).rejects.toThrow('send courseId, listId or date');
    await expect(repo.setKanjiTestSettings(db, { courseId: 'x' }, now)).rejects.toThrow('courseId must be a course id');
  });

  it('keeps a list chosen before courses for the course', async () => {
    const vocab = await repo.createList(db, 'Class words', now);
    await db.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('kanji_test', ?, ?)").bind(JSON.stringify({ listId: vocab.id, date: null }), now.toISOString()).run();
    expect((await repo.kanjiTestSettings(db)).listId).toBe(vocab.id);
    // Saving only the date keeps it, now on the course itself.
    expect((await repo.setKanjiTestSettings(db, { date: '2026-12-16' }, now)).listId).toBe(vocab.id);
    expect((await listCourses(db))[0].listId).toBe(vocab.id);
    expect((await repo.kanjiTestSettings(db)).listId).toBe(vocab.id);
  });

  it('asks about your words written with kanji, not the ones you ignored', async () => {
    const vocab = await repo.createList(db, 'Sakura Kanji Vocab', now);
    await repo.importWords(db, parseRenshuuExport('住所/じゅうしょ - address\nすむ - to live\n遠い/とおい - far').words, vocab.id, now);
    const far = (await repo.listWords(db, vocab.id)).find((w) => w.kana === 'とおい')!;
    const course = (await listCourses(db))[0];
    expect((await repo.kanjiTestWords(db, vocab.id, course.id)).map((w) => w.kanji)).toEqual(['住所', '遠い']);
    await db.prepare("UPDATE words SET status = 'ignored' WHERE id = ?").bind(far.id).run();
    expect((await repo.kanjiTestWords(db, vocab.id, course.id)).map((w) => w.kanji)).toEqual(['住所']);
    expect(await repo.kanjiTestWords(db, null, course.id)).toEqual([]);
  });

  it('also asks about words linked to the course’s lessons, wherever they are, with their lessons', async () => {
    const vocab = await repo.createList(db, 'Sakura Kanji Vocab', now);
    const manga = await repo.createList(db, 'Manga words', now);
    await repo.importWords(db, parseRenshuuExport('住所/じゅうしょ - address').words, vocab.id, now);
    await repo.importWords(db, parseRenshuuExport('電車/でんしゃ - train\n遠い/とおい - far').words, manga.id, now);
    const course = (await listCourses(db))[0];
    const l2 = course.lessons.find((l) => l.label === '2')!;
    const far = (await repo.listWords(db, manga.id)).find((w) => w.kana === 'とおい')!;
    await linkWords(db, [{ lessonId: l2.id, wordId: far.id }], now);
    const words = await repo.kanjiTestWords(db, vocab.id, course.id);
    expect(words.map((w) => [w.kanji, w.lessons])).toEqual([
      ['住所', []],
      ['遠い', [l2.id]],
    ]);
  });

  it('puts kanji off for later, keeping their hooks', async () => {
    await repo.setKanjiHook(db, '遠', 'a long road', now);
    expect(await repo.setKanjiLater(db, ['遠', '近'], true, now)).toEqual(['近', '遠']);
    expect(await repo.setKanjiLater(db, ['近'], false, now)).toEqual(['遠']);
    expect(await repo.kanjiHook(db, '遠')).toBe('a long road');
    await expect(repo.setKanjiLater(db, ['か'], true, now)).rejects.toThrow('not a kanji');
    await expect(repo.setKanjiLater(db, [], true, now)).rejects.toThrow('1–200 kanji');
    await expect(repo.setKanjiLater(db, ['遠'], 'yes', now)).rejects.toThrow('later must be');
  });

  it('counts misses and rights per question', async () => {
    await repo.recordKanjiAnswer(db, 'reading:1', false, now);
    await repo.recordKanjiAnswer(db, 'reading:1', true, now);
    await repo.recordKanjiAnswer(db, 'meaning:遠', false, now);
    expect(await repo.kanjiPracticeStats(db)).toEqual({ 'reading:1': { misses: 1, rights: 1 }, 'meaning:遠': { misses: 1, rights: 0 } });
    await expect(repo.recordKanjiAnswer(db, 'drop table', true, now)).rejects.toThrow('question key');
    await expect(repo.recordKanjiAnswer(db, 'reading:1', 1, now)).rejects.toThrow('right must be');
  });

  it('gathers the lessons, look-alikes and your words for the screen', async () => {
    const vocab = await repo.createList(db, 'Kanji', now);
    await repo.importWords(db, parseRenshuuExport('夜/よる - night\n猫/ねこ - cat').words, vocab.id, now);
    await repo.setKanjiLater(db, ['朝'], true, now);
    const data = await kanjiTestData(db, createDictDb());
    expect(data.lessons).toHaveLength(20);
    expect(data.courses.map((c) => c.name)).toEqual(['Sakura N4']);
    const l10 = data.lessons.find((l) => l.label === '10')!;
    expect(l10.theme).toBe('時 Time');
    const yoru = l10.kanji.find((k) => k.literal === '夜')!;
    expect(yoru.meanings).toEqual(['night', 'evening']);
    expect(yoru.readings).toContain('よる');
    expect(l10.kanji.find((k) => k.literal === '朝')!.later).toBe(true);
    // The sample dictionary has few kanji: 校 shares 亠 with 夜.
    expect(yoru.similar).toEqual(['校']);
    expect(data.words.map((w) => w.kanji)).toEqual(['夜', '猫']);
    expect(data.words[0].lessons).toEqual([]);
  });
});

describe('a kanji’s readings beside a word', () => {
  const shut = { on: ['ヘイ'], kun: ['と.じる', 'と.ざす', 'し.める', 'し.まる'] };
  it('puts the reading the word uses first', () => {
    expect(readingsIn(shut, 'へい').map((r) => [r.reading, r.used])).toEqual([
      ['ヘイ', true],
      ['と.じる', false],
      ['と.ざす', false],
      ['し.める', false],
      ['し.まる', false],
    ]);
    // Over a run of kanji the reading can't split (閉館, へいかん), it's still found.
    expect(readingsIn(shut, 'へいかん')[0]).toEqual({ reading: 'ヘイ', used: true });
    // With no word, two kun then the on reading come first.
    expect(readingsIn(shut).map((r) => r.reading)).toEqual(['と.じる', 'と.ざす', 'ヘイ', 'し.める', 'し.まる']);
  });
});
