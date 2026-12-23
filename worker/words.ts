import type { ImportedWord } from '../shared/renshuu';
import { coreMeaning } from '../shared/meaning';
import type { PageStage } from '../shared/pageSession';
import { MAX_HOOK } from '../shared/study';
import { AppError, iso, isUniqueViolation, joinList, LIST_IDS, listIds, paceFromArchived, toWord, type Word, type WordRow } from './db';
import { getListRow } from './lists';

// Your words: importing, browsing, editing and what you can do with one.

export interface ImportSummary {
  /** New words. */
  added: number;
  /** Words you had in other lists, now in this one too. */
  joined: number;
  /** Words already in this list. */
  duplicates: number;
}

export async function importWords(db: D1Database, words: ImportedWord[], listId: number, now: Date): Promise<ImportSummary> {
  const list = await db.prepare('SELECT name, archived_at FROM lists WHERE id = ?').bind(listId).first<{ name: string; archived_at: string | null }>();
  if (!list) throw new AppError(404, 'list not found');
  if (list.archived_at) throw new AppError(409, 'that list is archived; unarchive it first');
  const max = await db.prepare('SELECT IFNULL(MAX(source_order), 0) AS m FROM words').first<{ m: number }>();
  const base = max?.m ?? 0;
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO words
       (kana, kanji, senses, core_meaning, pos, source, source_list, list_id, source_order, renshuu_mastery, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'renshuu', ?, ?, ?, ?, 'unverified', ?, ?)`,
  );
  let added = 0;
  let joined = 0;
  const chunk = 50;
  for (let i = 0; i < words.length; i += chunk) {
    // Each word, then its place in the list: a word you had elsewhere joins this list too.
    const results = await db.batch(
      words.slice(i, i + chunk).flatMap((w, j) => [
        stmt.bind(
          w.kana,
          w.kanji,
          JSON.stringify(w.senses),
          coreMeaning(w.senses),
          w.pos,
          list.name,
          listId,
          base + i + j + 1,
          w.mastery,
          iso(now),
          iso(now),
        ),
        joinList(db, listId, w.kana, w.kanji, now),
      ]),
    );
    results.forEach((r, k) => (k % 2 ? (joined += r.meta.changes ?? 0) : (added += r.meta.changes ?? 0)));
  }
  await paceFromArchived(db, listId).run();
  return { added, joined: joined - added, duplicates: words.length - joined };
}

export async function getWord(db: D1Database, id: number): Promise<Word> {
  const row = await db.prepare('SELECT * FROM words WHERE id = ?').bind(id).first<WordRow>();
  if (!row) throw new AppError(404, 'word not found');
  return toWord(row);
}

/** A word as its list shows it: where it is and how its reviews go. */
export interface ListWord extends Word {
  /** Every list it's in, by id (listId is the one that paces it). */
  lists: number[];
  /** The lists it can't be taken out of: its only one, or its unfinished page's. setWordList refuses them. */
  fixedLists: number[];
  page: { id: number; number: number; stage: PageStage } | null;
  /** The earlier of its two cards' due dates, or null before it has cards. */
  nextDue: string | null;
  lapses: number;
  /** Real reviews, not counting the check pass or graduation. */
  reviews: number;
  hasCards: boolean;
  /** Its check pass answer can be undone: nothing has happened to it since. */
  canCheckAgain: boolean;
}

type ListWordRow = WordRow & {
  list_ids: string | null;
  page_id: number | null;
  page_number: number | null;
  page_stage: PageStage | null;
  next_due: string | null;
  lapses: number | null;
  cards: number;
  reviews: number | null;
  /** Log rows other than the check pass's own: reviews and graduations. */
  since_check: number | null;
};

// review_log has no index on word_id, so it's read once and grouped, not
// once per word.
const LIST_WORD_SQL = `SELECT w.*, pw.page_id, p.number AS page_number, p.stage AS page_stage,
    (SELECT MIN(due) FROM cards c WHERE c.word_id = w.id) AS next_due,
    (SELECT MAX(lapses) FROM cards c WHERE c.word_id = w.id) AS lapses,
    (SELECT COUNT(*) FROM cards c WHERE c.word_id = w.id) AS cards,
    r.reviews, r.since_check,
    ${LIST_IDS()} AS list_ids
  FROM words w LEFT JOIN page_words pw ON pw.word_id = w.id LEFT JOIN pages p ON p.id = pw.page_id
  LEFT JOIN (
    SELECT word_id, SUM(kind = 'review') AS reviews, SUM(kind != 'triage') AS since_check FROM review_log GROUP BY word_id
  ) r ON r.word_id = w.id`;

/**
 * SQL: word ? (bound twice) can have its check pass answer undone: nothing
 * happened to it since, no page and no review or graduation. canCheckAgain
 * and checkAgain both use it, so the button and the change agree.
 */
const UNTOUCHED_SINCE_CHECK = `NOT EXISTS (SELECT 1 FROM page_words WHERE word_id = ?) AND NOT EXISTS (SELECT 1 FROM review_log WHERE word_id = ? AND kind != 'triage')`;

function toListWord(r: ListWordRow): ListWord {
  const status = r.status;
  const lists = listIds(r.list_ids);
  return {
    ...toWord(r),
    lists,
    fixedLists: lists.length === 1 ? lists : status === 'on_page' && r.list_id !== null ? [r.list_id] : [],
    page: r.page_id === null ? null : { id: r.page_id, number: r.page_number!, stage: r.page_stage! },
    nextDue: r.next_due,
    lapses: r.lapses ?? 0,
    reviews: r.reviews ?? 0,
    hasCards: r.cards > 0,
    // The same test as UNTOUCHED_SINCE_CHECK.
    canCheckAgain: status !== 'unverified' && status !== 'on_page' && r.page_id === null && !r.since_check,
  };
}

/** Every word of a list, in the order they joined it (a word put back to relearn moves first). */
export async function listWords(db: D1Database, listId: number): Promise<ListWord[]> {
  await getListRow(db, listId);
  const rows = await db
    .prepare(`${LIST_WORD_SQL} JOIN list_words lm ON lm.word_id = w.id AND lm.list_id = ? ORDER BY lm.position`)
    .bind(listId)
    .all<ListWordRow>();
  return rows.results.map(toListWord);
}

export async function getListWord(db: D1Database, id: number): Promise<ListWord> {
  const row = await db.prepare(`${LIST_WORD_SQL} WHERE w.id = ?`).bind(id).first<ListWordRow>();
  if (!row) throw new AppError(404, 'word not found');
  return toListWord(row);
}

export interface WordChanges {
  kana?: unknown;
  kanji?: unknown;
  coreMeaning?: unknown;
  hook?: unknown;
}

/** A word on a page you're drilling stays as it is, so the page keeps its words and its one list. */
function notOnPage(word: ListWord, doing: string) {
  if (word.status === 'on_page') throw new AppError(409, `this word is on page ${word.page?.number ?? '?'}, which isn't finished; ${doing} after the page`);
}

/** The guarded change found the word changed in between (the other device, say): nothing was done. */
export function changedMeanwhile(result: D1Result | undefined) {
  if (!result?.meta.changes) throw new AppError(409, 'this word just changed elsewhere; reload and try again');
}

/** Kana, with ー, 〜 and ・ (as in Renshuu's readings). */
const KANA = /^[\p{Script=Hiragana}\p{Script=Katakana}ー〜・ ]+$/u;

/**
 * Edits a word's kanji, kana, core meaning or memory hook. Its lists change with setWordList.
 * The full senses stay as they were imported. Changing how a leech is shown
 * (spelling, meaning or a new hook) lets it back into review (letIn).
 */
export async function updateWord(db: D1Database, id: number, changes: WordChanges, now: Date): Promise<ListWord> {
  // An app from before a word could be in several lists moved it so: say it didn't, rather than nothing.
  if ('listId' in changes) throw new AppError(400, "a word's lists change with PUT /words/:id/lists; reload the app");
  const word = await getListWord(db, id);
  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  const set = (col: string, value: string | number | null) => {
    sets.push(`${col} = ?`);
    values.push(value);
  };
  let kana = word.kana;
  let kanji = word.kanji;
  if (changes.kana !== undefined) {
    kana = String(changes.kana ?? '').normalize('NFKC').trim();
    if (!kana) throw new AppError(400, 'a word needs its kana');
    if (!KANA.test(kana)) throw new AppError(400, 'the reading must be in kana');
    set('kana', kana);
  }
  if (changes.kanji !== undefined) {
    kanji = String(changes.kanji ?? '').normalize('NFKC').trim() || null;
    set('kanji', kanji);
  }
  // A new spelling drops the dictionary link; it's looked up again (worker/dict.ts).
  if (kana !== word.kana || kanji !== word.kanji) {
    set('dict_seq', null);
    set('dict_checked', null);
    set('furigana', null);
    set('usually_kana', 0);
  }
  if (changes.coreMeaning !== undefined) {
    const meaning = String(changes.coreMeaning ?? '').trim();
    if (!meaning) throw new AppError(400, 'meaning must not be empty');
    set('core_meaning', meaning);
  }
  if (changes.hook !== undefined) {
    const hook = changes.hook === null ? '' : typeof changes.hook === 'string' ? changes.hook.trim() : null;
    if (hook === null) throw new AppError(400, 'hook must be text');
    if ([...hook].length > MAX_HOOK) throw new AppError(400, `a hook is at most ${MAX_HOOK} characters`);
    set('hook', hook || null);
  }
  if (sets.length === 0) return word;
  const reshown = (col: string, before: string | null) => sets.some((s, i) => s === `${col} = ?` && values[i] !== before);
  const fixed = reshown('kana', word.kana) || reshown('kanji', word.kanji) || reshown('core_meaning', word.coreMeaning) || (reshown('hook', word.hook) && values[sets.indexOf('hook = ?')] !== null);
  if (word.leechAt && fixed) set('leech_at', null);
  set('updated_at', iso(now));
  try {
    const results = await db.batch([
      db.prepare(`UPDATE words SET ${sets.join(', ')} WHERE id = ?`).bind(...values, id),
      ...(word.leechAt && fixed ? [letIn(db, id)] : []),
    ]);
    changedMeanwhile(results[0]);
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError(409, 'you already have a word with that kanji and kana');
    throw e;
  }
  return getListWord(db, id);
}

/**
 * Counts a word's lapses afresh from here: each card takes LEECH_LAPSES more
 * of its own to make the word a leech again.
 */
const letIn = (db: D1Database, wordId: number) => db.prepare('UPDATE cards SET lapse_base = lapses WHERE word_id = ?').bind(wordId);

/** Sets a word aside: it leaves the check pass, pages and review, and keeps its history. A set-aside word is no leech. */
export async function setAside(db: D1Database, id: number, now: Date): Promise<ListWord> {
  const word = await getListWord(db, id);
  if (word.status === 'ignored') return word;
  notOnPage(word, 'set it aside');
  changedMeanwhile(
    await db.prepare(`UPDATE words SET status = 'ignored', leech_at = NULL, updated_at = ? WHERE id = ? AND status = ?`).bind(iso(now), id, word.status).run(),
  );
  return getListWord(db, id);
}

/**
 * Brings a set-aside word back: to review if it has cards (with its lapses
 * counted afresh), otherwise to the check pass.
 */
export async function bringBack(db: D1Database, id: number, now: Date): Promise<ListWord> {
  const word = await getListWord(db, id);
  if (word.status !== 'ignored') throw new AppError(409, 'this word is not set aside');
  const results = await db.batch([
    db.prepare(`UPDATE words SET status = ?, updated_at = ? WHERE id = ? AND status = 'ignored'`).bind(word.hasCards ? 'graduated' : 'unverified', iso(now), id),
    letIn(db, id),
  ]);
  changedMeanwhile(results[0]);
  return getListWord(db, id);
}

/**
 * Puts a learned word (a leech, usually) back to waiting, first in its list
 * (its place in the word list moves to the top too), so the next page from
 * that list takes it. It leaves its old page, and graduating the new page
 * starts its cards afresh; its review history stays.
 */
export async function relearn(db: D1Database, id: number, now: Date): Promise<ListWord> {
  const word = await getListWord(db, id);
  if (word.status !== 'graduated') throw new AppError(409, 'only a learned word can be relearned on a new page');
  const results = await db.batch([
    db
      .prepare(
        `UPDATE words SET status = 'inbox', leech_at = NULL, updated_at = ?,
           source_order = (SELECT MIN(source_order) FROM words) - 1
         WHERE id = ? AND status = 'graduated'`,
      )
      .bind(iso(now), id),
    // Only once the word really moved (not when the other device got there first).
    db.prepare(`DELETE FROM page_words WHERE word_id = ? AND (SELECT status FROM words WHERE id = ?) = 'inbox'`).bind(id, id),
    // First in each of its lists, too.
    db
      .prepare(`UPDATE list_words SET position = (SELECT MIN(position) FROM list_words) - 1 WHERE word_id = ? AND (SELECT status FROM words WHERE id = ?) = 'inbox'`)
      .bind(id, id),
    // Set aside and brought back before its new page, it doesn't start as a leech.
    letIn(db, id),
  ]);
  changedMeanwhile(results[0]);
  return getListWord(db, id);
}

/**
 * Undoes a word's check pass answer, so the check pass asks again. Only while
 * nothing else has happened to it: no page and no real reviews. A word you've
 * reviewed is graded with Again instead, which FSRS is built for.
 */
export async function checkAgain(db: D1Database, id: number, now: Date): Promise<ListWord> {
  const word = await getListWord(db, id);
  if (word.status === 'unverified') return word;
  if (!word.canCheckAgain) {
    throw new AppError(409, word.page ? 'this word was learned on a page, so it is not checked again' : 'this word has reviews; grade it Again in review if you forgot it');
  }
  // One batch, guarded on the same conditions, so a review that lands in
  // between leaves the word as it was.
  const untouched = `id = ? AND status = ? AND ${UNTOUCHED_SINCE_CHECK}`;
  const guard = [id, word.status, id, id];
  const results = await db.batch([
    db.prepare(`DELETE FROM review_log WHERE word_id = ? AND kind = 'triage' AND EXISTS (SELECT 1 FROM words WHERE ${untouched})`).bind(id, ...guard),
    db.prepare(`DELETE FROM cards WHERE word_id = ? AND EXISTS (SELECT 1 FROM words WHERE ${untouched})`).bind(id, ...guard),
    db.prepare(`UPDATE words SET status = 'unverified', updated_at = ? WHERE ${untouched}`).bind(iso(now), ...guard),
  ]);
  changedMeanwhile(results.at(-1));
  return getListWord(db, id);
}

/** Deletes a word with its cards, reviews, furigana peeks and kanji lesson links. A learned page keeps its other words. */
export async function deleteWord(db: D1Database, id: number): Promise<void> {
  const word = await getListWord(db, id);
  notOnPage(word, 'delete it');
  // The status guard keeps a word that was just put on a page.
  const notOnAPage = `NOT EXISTS (SELECT 1 FROM words WHERE id = ? AND status = 'on_page')`;
  const results = await db.batch([
    db.prepare(`DELETE FROM review_log WHERE word_id = ? AND ${notOnAPage}`).bind(id, id),
    db.prepare(`DELETE FROM cards WHERE word_id = ? AND ${notOnAPage}`).bind(id, id),
    db.prepare(`DELETE FROM kanji_hints WHERE word_id = ? AND ${notOnAPage}`).bind(id, id),
    db.prepare(`DELETE FROM kanji_lesson_words WHERE word_id = ? AND ${notOnAPage}`).bind(id, id),
    db.prepare(`DELETE FROM page_words WHERE word_id = ? AND ${notOnAPage}`).bind(id, id),
    db.prepare(`DELETE FROM list_words WHERE word_id = ? AND ${notOnAPage}`).bind(id, id),
    db.prepare(`DELETE FROM words WHERE id = ? AND status != 'on_page'`).bind(id),
  ]);
  changedMeanwhile(results.at(-1));
}
