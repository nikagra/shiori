import { beforeEach, describe, expect, it } from 'vitest';
import { chapterName, checkChapter, forLater, parseReadingFile, type ChapterInput } from '../shared/reading';
import * as reading from '../worker/reading';
import { createTestDb } from './d1';

const now = new Date('2026-12-29T20:00:00Z');

/** A made-up chapter of two pages: the repository holds no book text (it's public). */
const sample = (over: Partial<ChapterInput> = {}): ChapterInput => ({
  kind: 'manga',
  work: 'Test manga',
  volume: 1,
  chapter: 3,
  title: 'Down the mountain',
  pages: [
    {
      label: '52',
      bubbles: [
        {
          text: '今日[きょう]から日記[にっき]をつけることにした',
          translation: 'From today I decided to keep a diary.',
          words: [{ word: '日記', reading: 'にっき', meaning: 'diary' }],
          grammar: [{ pattern: '～ことにした', level: 'N4', note: 'I decided to …' }],
        },
        { text: '山[やま]を下[くだ]るよ', translation: 'I’m going down the mountain.', words: [], grammar: [] },
      ],
    },
    { label: null, bubbles: [] },
  ],
  ...over,
});

describe('chapter files', () => {
  it('checks a chapter', () => {
    const { chapter, problems } = checkChapter({ ...sample(), title: undefined, volume: undefined });
    expect(problems).toEqual([]);
    expect(chapter).toMatchObject({ title: '', volume: null, pages: [{ label: '52' }, { label: null, bubbles: [] }] });
    // A grammar point the lists don't have takes no level; a word's meaning may be null.
    const loose = { ...sample().pages[0].bubbles[0], words: [{ word: '日記', reading: 'にっき', meaning: null }], grammar: [{ pattern: 'verb left out', level: null, note: 'clipped' }] };
    expect(checkChapter({ ...sample(), pages: [{ label: '1', bubbles: [loose] }] }).chapter!.pages[0].bubbles[0]).toMatchObject({ words: [{ word: '日記', reading: 'にっき' }], grammar: [{ level: null }] });
    expect(checkChapter({ ...sample(), kind: ['manga'] }).problems).toEqual(['chapter: kind must be manga or book']);
    expect(checkChapter({ ...sample(), pages: [{ label: -3, bubbles: [] }] }).problems).toHaveLength(1);
    // A page number may be given as a number.
    expect(checkChapter({ ...sample(), pages: [{ label: 7, bubbles: [] }] }).chapter!.pages[0].label).toBe('7');
  });

  it('says what is wrong in a hand-made file', () => {
    const bad = {
      ...sample(),
      kind: 'comic',
      chapter: 1.5,
      pages: [{ bubbles: [{ text: '', translation: 'x', words: [{ word: '日記', reading: 'にっき', meaning: 3 }], grammar: [{ pattern: '～ことにした', level: 'N6', note: 'x' }] }] }],
    };
    expect(checkChapter(bad).problems).toEqual([
      'chapter: kind must be manga or book',
      'chapter: chapter must be a whole number',
      'chapter, page 1, bubble 1: text must be 1–400 characters',
      'chapter, page 1, bubble 1: words: word 1 meaning must be text, at most 60 characters',
      'chapter, page 1, bubble 1: grammar 1 level must be one of N5, N4, N3, N2, N1, or null',
    ]);
    expect(checkChapter({ ...sample(), pages: [] }).problems).toEqual(['chapter: pages must list 1–80 pages']);
  });

  it('takes one chapter, a list, or { chapters }', () => {
    expect(parseReadingFile(JSON.stringify(sample())).chapters).toHaveLength(1);
    expect(parseReadingFile(JSON.stringify([sample(), sample({ chapter: 4 })])).chapters).toHaveLength(2);
    expect(parseReadingFile(JSON.stringify({ chapters: [sample()] })).chapters).toHaveLength(1);
    expect(parseReadingFile('nope').problems).toEqual(['the file is not JSON']);
    expect(parseReadingFile('[]').problems).toEqual(['the file has no chapters']);
    expect(parseReadingFile(JSON.stringify([sample(), { ...sample(), work: '' }])).problems).toEqual(['chapter 2: work must be 1–120 characters']);
  });

  it('names a chapter, and puts grammar above N4 away for later', () => {
    expect(chapterName(sample())).toBe('Test manga 1 · Chapter 3: Down the mountain');
    expect(chapterName(sample(), false)).toBe('Volume 1 · Chapter 3: Down the mountain');
    expect(chapterName({ ...sample(), volume: null, title: '' }, false)).toBe('Chapter 3');
    expect(['N5', 'N4', 'N3', 'N1', null].map((l) => forLater(l as never))).toEqual([false, false, true, true, false]);
  });
});

describe('reading in the database', () => {
  let db: D1Database;
  beforeEach(() => {
    db = createTestDb();
  });

  it('adds a chapter, gives it page by page, and keeps the page you are on through a newer file', async () => {
    expect(await reading.saveChapters(db, { chapters: [sample()] }, now)).toEqual({ added: 1, updated: 0 });
    const [summary] = await reading.listChapters(db);
    expect(summary).toMatchObject({ work: 'Test manga', volume: 1, chapter: 3, pages: 2, at: 0, finishedAt: null });
    const chapter = await reading.getChapter(db, summary.id);
    expect(chapter.pageList.map((p) => [p.label, p.bubbles.length])).toEqual([
      ['52', 2],
      [null, 0],
    ]);
    expect(chapter.pageList[0].bubbles[0]).toEqual({ ...sample().pages[0].bubbles[0], words: [{ word: '日記', reading: 'にっき', meaning: 'diary', mine: null }] });

    // The last page isn't read until you say the chapter is done; going back keeps it read.
    expect(await reading.setPage(db, summary.id, 1, false, now)).toMatchObject({ at: 1, finishedAt: null });
    expect(await reading.setPage(db, summary.id, 1, true, now)).toMatchObject({ at: 1, finishedAt: now.toISOString() });
    expect(await reading.setPage(db, summary.id, 0, false, new Date())).toMatchObject({ at: 0, finishedAt: now.toISOString() });
    await expect(reading.setPage(db, summary.id, 2, false, now)).rejects.toThrow('page must be 0–1');
    // A newer file of the same chapter replaces its pages; the page you're on stays, within the chapter.
    const shorter = sample({ title: 'New title', pages: [sample().pages[0]] });
    expect(await reading.saveChapters(db, { chapters: [shorter, sample({ volume: null })] }, now)).toEqual({ added: 1, updated: 1 });
    const list = await reading.listChapters(db);
    expect(list.map((c) => [c.volume, c.title, c.pages, c.at])).toEqual([
      [null, 'Down the mountain', 2, 0],
      [1, 'New title', 1, 0],
    ]);
    await reading.setPage(db, list[0].id, 1, true, now);
    await reading.saveChapters(db, { chapters: [sample({ volume: null })] }, now);
    expect((await reading.listChapters(db))[0]).toMatchObject({ at: 1, finishedAt: now.toISOString() });
    // A shorter file: the page you're on stays within the chapter.
    await reading.saveChapters(db, { chapters: [sample({ volume: null, pages: [sample().pages[0]] })] }, now);
    expect((await reading.listChapters(db))[0]).toMatchObject({ at: 0, pages: 1 });
    await expect(reading.saveChapters(db, { chapters: [sample(), sample()] }, now)).rejects.toThrow('the same chapter is in the file twice');
  });

  it('shows the words you have, in Manga first', async () => {
    await reading.saveChapters(db, { chapters: [sample()] }, now);
    const t = now.toISOString();
    // A list whose name sorts before Manga: Manga still comes first, as the chapter is manga.
    const list = await db.prepare("INSERT INTO lists (name, created_at, updated_at) VALUES ('A list', ?, ?) RETURNING id").bind(t, t).first<{ id: number }>();
    const manga = await db.prepare("SELECT id FROM lists WHERE name = 'Manga'").first<{ id: number }>();
    const word = await db
      .prepare(`INSERT INTO words (kana, kanji, senses, core_meaning, source, source_order, status, list_id, created_at, updated_at) VALUES ('にっき', '日記', '["diary"]', 'diary', 'dict', 1, 'inbox', ?, ?, ?) RETURNING id`)
      .bind(list!.id, t, t)
      .first<{ id: number }>();
    for (const l of [list!.id, manga!.id]) await db.prepare('INSERT INTO list_words (list_id, word_id, position, added_at) VALUES (?, ?, 1, ?)').bind(l, word!.id, t).run();
    const [summary] = await reading.listChapters(db);
    expect((await reading.getChapter(db, summary.id)).pageList[0].bubbles[0].words[0].mine).toEqual({ listName: 'Manga' });
    // A book's words: Books first, else the first list by name.
    await reading.saveChapters(db, { chapters: [sample({ kind: 'book' })] }, now);
    expect((await reading.getChapter(db, summary.id)).pageList[0].bubbles[0].words[0].mine).toEqual({ listName: 'A list' });
  });

  it('deletes a chapter with its pages', async () => {
    await reading.saveChapters(db, { chapters: [sample()] }, now);
    const [summary] = await reading.listChapters(db);
    await reading.deleteChapter(db, summary.id);
    expect(await reading.listChapters(db)).toEqual([]);
    expect(await db.prepare('SELECT COUNT(*) AS n FROM reading_bubbles').first()).toEqual({ n: 0 });
    await expect(reading.getChapter(db, summary.id)).rejects.toThrow('chapter not found');
  });
});
