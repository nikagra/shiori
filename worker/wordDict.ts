import { normalizeKana } from '../shared/kana';
import { type WordState as WordStatus } from '../shared/wordSearch';
import { dictInfo, entryCoreMeaning, pairs, posLabel, senseStrings, sensesFor, type DictEntry, type WordDictInfo } from '../shared/dictionary';
import { AppError, inList, iso, isUniqueViolation, joinList, NEXT_POSITION, paceFromArchived } from './db';
import { getListRow } from './lists';
import { changedMeanwhile, getListWord, type ListWord } from './words';

// Your words and the dictionary (the dictionary itself is worker/dict.ts).

/** dict_checked for a word whose entry you chose (or said none fits): it's never looked up again by itself. */
export const DICT_CHOSEN = 1_000_000;

export interface WordToLookUp {
  id: number;
  kana: string;
  kanji: string | null;
  senses: string[];
}

/**
 * Words with no dictionary entry that haven't been looked up since this much
 * of the dictionary was loaded: new words, and words with no match while it
 * was still loading.
 */
export async function wordsToLookUp(db: D1Database, loaded: number, limit: number, id?: number): Promise<{ words: WordToLookUp[]; remaining: number }> {
  const where = `dict_seq IS NULL AND (dict_checked IS NULL OR dict_checked < ?)${id === undefined ? '' : ' AND id = ?'}`;
  const params = id === undefined ? [loaded] : [loaded, id];
  const [rows, count] = await db.batch([
    db.prepare(`SELECT id, kana, kanji, senses FROM words WHERE ${where} ORDER BY id LIMIT ?`).bind(...params, limit),
    db.prepare(`SELECT COUNT(*) AS n FROM words WHERE ${where}`).bind(...params),
  ]);
  const words = (rows.results as { id: number; kana: string; kanji: string | null; senses: string }[]).map((r) => ({ ...r, senses: JSON.parse(r.senses) as string[] }));
  return { words, remaining: (count.results[0] as { n: number }).n };
}

/** Saves what the dictionary says about each word, unless its spelling changed in between. Not an edit of yours, so updated_at stays. */
export async function saveDictInfo(db: D1Database, items: { word: WordToLookUp; info: WordDictInfo; checked: number }[]): Promise<void> {
  const stmt = db.prepare(
    `UPDATE words SET dict_seq = ?, dict_checked = ?, furigana = ?, usually_kana = ?
     WHERE id = ? AND kana = ? AND IFNULL(kanji, '') = IFNULL(?, '') AND IFNULL(dict_checked, 0) < ${DICT_CHOSEN}`,
  );
  for (let i = 0; i < items.length; i += 50) {
    await db.batch(
      items
        .slice(i, i + 50)
        .map(({ word, info, checked }) =>
          stmt.bind(info.dictSeq, checked, info.furigana ? JSON.stringify(info.furigana) : null, info.usuallyKana ? 1 : 0, word.id, word.kana, word.kanji),
        ),
    );
  }
}

/** The pair in an entry that spells this word, or the entry's first one. */
function pairFor(entry: DictEntry, kanji: string | null, kana: string) {
  const all = pairs(entry, true);
  const same = (r: string) => normalizeKana(r) === normalizeKana(kana);
  return all.find(([k, r]) => same(r) && k === kanji) ?? all.find(([, r]) => same(r)) ?? all[0];
}

/** Links a word to the entry you picked, or (null) to none: "not in the dictionary". */
export async function linkEntry(db: D1Database, id: number, entry: DictEntry | null, now: Date): Promise<ListWord> {
  const word = await getListWord(db, id);
  const pair = entry && pairFor(entry, word.kanji, word.kana);
  const info = entry ? dictInfo(word, { entry, kanji: pair?.[0] ?? null, kana: pair?.[1] ?? word.kana }) : null;
  changedMeanwhile(
    await db
      .prepare(`UPDATE words SET dict_seq = ?, dict_checked = ?, furigana = ?, usually_kana = ?, updated_at = ? WHERE id = ? AND kana = ? AND IFNULL(kanji, '') = IFNULL(?, '')`)
      .bind(info?.dictSeq ?? null, DICT_CHOSEN, info?.furigana ? JSON.stringify(info.furigana) : null, info?.usuallyKana ? 1 : 0, iso(now), id, word.kana, word.kanji)
      .run(),
  );
  return getListWord(db, id);
}

export interface NewWord {
  /** The written form you chose, or null to write it in kana. */
  kanji: string | null;
  kana: string;
  coreMeaning?: unknown;
}

/**
 * Adds a word from the dictionary to a list. It waits for a page, like a word
 * you didn't know in the check pass: you looked it up because you didn't. A
 * word you have already joins the list as it is, with its progress.
 */
export async function addFromDict(db: D1Database, listId: number, entry: DictEntry, chosen: NewWord, now: Date): Promise<ListWord> {
  const list = await getListRow(db, listId);
  if (list.archived_at) throw new AppError(409, 'that list is archived; unarchive it first');
  const ok = pairs(entry, true).some(([k, r]) => r === chosen.kana && (chosen.kanji === null || k === chosen.kanji));
  if (!ok) throw new AppError(400, 'that spelling is not in this dictionary entry');
  const existing = await db
    .prepare(`SELECT id, ${inList('id')} AS here FROM words WHERE kana = ? AND IFNULL(kanji, '') = IFNULL(?, '')`)
    .bind(listId, chosen.kana, chosen.kanji)
    .first<{ id: number; here: number }>();
  if (existing?.here) throw new AppError(409, `you already have this word in ${list.name}`);
  if (existing) return setWordList(db, existing.id, listId, true, now);
  const senses = sensesFor(entry, chosen.kanji, chosen.kana);
  const core = String(chosen.coreMeaning ?? '').trim() || entryCoreMeaning(senses);
  const info = dictInfo({ kanji: chosen.kanji, kana: chosen.kana }, { entry, kanji: chosen.kanji ?? pairFor(entry, null, chosen.kana)?.[0] ?? null, kana: chosen.kana });
  // The word and its place in the list, in one batch.
  const [inserted] = await db
    .batch<{ id: number }>([
      db
        .prepare(
          `INSERT INTO words
             (kana, kanji, senses, core_meaning, pos, source, source_list, list_id, source_order, renshuu_mastery, status,
              dict_seq, dict_checked, furigana, usually_kana, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'dictionary', ?, ?, (SELECT IFNULL(MAX(source_order), 0) + 1 FROM words), NULL, 'inbox', ?, ?, ?, ?, ?, ?)
           RETURNING id`,
        )
        .bind(
          chosen.kana,
          chosen.kanji,
          JSON.stringify(senseStrings(senses)),
          core,
          posLabel(senses[0]?.pos ?? []) || null,
          list.name,
          listId,
          entry.seq,
          DICT_CHOSEN,
          info.furigana ? JSON.stringify(info.furigana) : null,
          info.usuallyKana ? 1 : 0,
          iso(now),
          iso(now),
        ),
      joinList(db, listId, chosen.kana, chosen.kanji, now),
    ])
    .catch((e: unknown) => {
      if (isUniqueViolation(e)) throw new AppError(409, 'you already have this word');
      throw e;
    });
  return getListWord(db, inserted.results[0].id);
}

/**
 * Puts a word in a list, or takes it out (Mikita, 9 Dec: a word can be in
 * several lists; its progress is the word's, whichever list shows it). A word
 * stays in at least one list, and one on an unfinished page stays in that
 * page's list. Taken out of the list that paces it, it's paced by another of
 * its lists.
 */
export async function setWordList(db: D1Database, wordId: number, listId: number, member: boolean, now: Date): Promise<ListWord> {
  const word = await getListWord(db, wordId);
  const list = await getListRow(db, listId);
  if (member === word.lists.includes(listId)) return word;
  if (member) {
    if (list.archived_at) throw new AppError(409, 'that list is archived; unarchive it first');
    await db.batch([
      db.prepare(`INSERT OR IGNORE INTO list_words (list_id, word_id, position, added_at) VALUES (?, ?, ${NEXT_POSITION}, ?)`).bind(listId, wordId, iso(now)),
      // A word in no list yet (from before lists) is paced by this one.
      db.prepare('UPDATE words SET list_id = ?, updated_at = ? WHERE id = ? AND list_id IS NULL').bind(listId, iso(now), wordId),
      paceFromArchived(db, listId),
    ]);
    return getListWord(db, wordId);
  }
  if (word.fixedLists.includes(listId)) {
    throw new AppError(
      409,
      word.lists.length === 1
        ? `this word is only in ${list.name}; put it in another list first, or delete it`
        : `this word is on page ${word.page?.number ?? '?'} from ${list.name}, which isn't finished; take it out after the page`,
    );
  }
  // Guarded, as the other device may have changed it: a word put on a page
  // from this list in between stays in it, and a word stays in one list.
  const notOnItsPage = `NOT EXISTS (SELECT 1 FROM words WHERE id = ? AND status = 'on_page' AND list_id = ?)`;
  const notItsLast = `(SELECT COUNT(*) FROM list_words WHERE word_id = ?) > 1`;
  const results = await db.batch([
    db.prepare(`DELETE FROM list_words WHERE list_id = ? AND word_id = ? AND ${notOnItsPage} AND ${notItsLast}`).bind(listId, wordId, wordId, listId, wordId),
    db
      .prepare(
        `UPDATE words SET list_id = (SELECT list_id FROM list_words WHERE word_id = ?1 ORDER BY position LIMIT 1), updated_at = ?2
         WHERE id = ?1 AND list_id = ?3 AND NOT EXISTS (SELECT 1 FROM list_words WHERE word_id = ?1 AND list_id = ?3)`,
      )
      .bind(wordId, iso(now), listId),
  ]);
  changedMeanwhile(results[0]);
  return getListWord(db, wordId);
}

/** One of your words linked to a dictionary entry. */
export interface EntryWord {
  id: number;
  dictSeq: number;
  kana: string;
  kanji: string | null;
  status: WordStatus;
  listId: number | null;
  listName: string | null;
}

/** Your words linked to these entries, to show which search results you have already. */
export async function wordsForEntries(db: D1Database, seqs: number[]): Promise<EntryWord[]> {
  if (!seqs.length) return [];
  const rows = await db
    .prepare(
      `SELECT w.id, w.dict_seq, w.kana, w.kanji, w.status, w.list_id, l.name FROM words w LEFT JOIN lists l ON l.id = w.list_id
       WHERE w.dict_seq IN (${seqs.map(() => '?').join(', ')})`,
    )
    .bind(...seqs)
    .all<{ id: number; dict_seq: number; kana: string; kanji: string | null; status: WordStatus; list_id: number | null; name: string | null }>();
  return rows.results.map((r) => ({ id: r.id, dictSeq: r.dict_seq, kana: r.kana, kanji: r.kanji, status: r.status, listId: r.list_id, listName: r.name }));
}

/** Your words by dictionary state, for Settings. */
export async function dictCounts(db: D1Database): Promise<{ linked: number; none: number; unchecked: number }> {
  const row = await db
    .prepare(
      `SELECT IFNULL(SUM(dict_seq IS NOT NULL), 0) AS linked, IFNULL(SUM(dict_seq IS NULL AND dict_checked IS NOT NULL), 0) AS none,
         IFNULL(SUM(dict_seq IS NULL AND dict_checked IS NULL), 0) AS unchecked FROM words`,
    )
    .first<{ linked: number; none: number; unchecked: number }>();
  return row ?? { linked: 0, none: 0, unchecked: 0 };
}
