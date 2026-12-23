import { type WordState as WordStatus } from '../shared/wordSearch';
import type { Ruby } from '../shared/furigana';

// What every part of the worker shares: the word row, errors and a few SQL fragments.
// The queries are by area: words, lists, pages, triage, review and so on.

export type { WordState as WordStatus } from '../shared/wordSearch';

export interface WordRow {
  id: number;
  kana: string;
  kanji: string | null;
  senses: string;
  core_meaning: string;
  pos: string | null;
  source: string;
  source_list: string | null;
  source_order: number;
  renshuu_mastery: number | null;
  status: WordStatus;
  list_id: number | null;
  dict_seq: number | null;
  dict_checked: number | null;
  furigana: string | null;
  usually_kana: number;
  leech_at: string | null;
  hook: string | null;
}

export interface Word {
  id: number;
  kana: string;
  kanji: string | null;
  senses: string[];
  coreMeaning: string;
  pos: string | null;
  sourceList: string | null;
  listId: number | null;
  mastery: number | null;
  status: WordStatus;
  /** The JMdict entry it's linked to, or null. */
  dictSeq: number | null;
  /** Looked up in the dictionary: 'linked', 'none' (no entry fits), or 'unchecked' (not yet). */
  dict: 'linked' | 'none' | 'unchecked';
  /** Readings per kanji from the dictionary. */
  furigana: Ruby[] | null;
  usuallyKana: boolean;
  /** When it became a leech: out of review until you act on it. */
  leechAt: string | null;
  /** Your own memory hook, shown with the answer. */
  hook: string | null;
}

export function toWord(r: WordRow): Word {
  return {
    id: r.id,
    kana: r.kana,
    kanji: r.kanji,
    senses: JSON.parse(r.senses) as string[],
    coreMeaning: r.core_meaning,
    pos: r.pos,
    sourceList: r.source_list,
    listId: r.list_id,
    mastery: r.renshuu_mastery,
    status: r.status,
    dictSeq: r.dict_seq,
    dict: r.dict_seq !== null ? 'linked' : r.dict_checked !== null ? 'none' : 'unchecked',
    furigana: r.furigana ? (JSON.parse(r.furigana) as Ruby[]) : null,
    usuallyKana: r.usually_kana === 1,
    leechAt: r.leech_at,
    hook: r.hook,
  };
}

export class AppError extends Error {
  constructor(
    public status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

export const iso = (d: Date) => d.toISOString();

export const daysBefore = (d: Date, days: number) => new Date(d.getTime() - days * 86_400_000);

/** SQL: the word (aliased w) is in a list that isn't archived (or in none). */
export const NOT_ARCHIVED = `(w.list_id IS NULL OR EXISTS (SELECT 1 FROM list_words m JOIN lists l ON l.id = m.list_id WHERE m.word_id = w.id AND l.archived_at IS NULL))`;

/** SQL: the word `word` (an id column, `w.id` by default) is in the list `list` (`?` by default). */
export const inList = (word = 'w.id', list = '?') => `EXISTS (SELECT 1 FROM list_words m WHERE m.word_id = ${word} AND m.list_id = ${list})`;

export const IN_LIST = inList();

/** SQL: the ids of the lists word `word` is in, comma-separated (read with listIds). */
export const LIST_IDS = (word = 'w.id') => `(SELECT group_concat(list_id) FROM list_words m WHERE m.word_id = ${word})`;

export const listIds = (ids: string | null) => (ids ? ids.split(',').map(Number).sort((a, b) => a - b) : []);

/**
 * A statement that has list ? pace the words in it that an archived list
 * paced, so their new cards get a share again (an archived list gets none).
 */
export const paceFromArchived = (db: D1Database, listId: number) =>
  db
    .prepare(
      `UPDATE words SET list_id = ?1 WHERE list_id IN (SELECT id FROM lists WHERE archived_at IS NOT NULL) AND status != 'on_page'
       AND ${inList('words.id', '?1')} AND (SELECT archived_at FROM lists WHERE id = ?1) IS NULL`,
    )
    .bind(listId);

/** SQL: the next place at the end of any list (one counter for all, like source_order). */
export const NEXT_POSITION = '(SELECT IFNULL(MAX(position), 0) + 1 FROM list_words)';

/** A statement that puts the word with this kanji and kana in list ?, at its end, unless it's there already. */
export const joinList = (db: D1Database, listId: number, kana: string, kanji: string | null, now: Date) =>
  db
    .prepare(
      `INSERT OR IGNORE INTO list_words (list_id, word_id, position, added_at)
       SELECT ?, id, ${NEXT_POSITION}, ? FROM words WHERE kana = ? AND IFNULL(kanji, '') = IFNULL(?, '')`,
    )
    .bind(listId, iso(now), kana, kanji);

/** True when a batch failed on a UNIQUE constraint, i.e. another request got there first. */
export const isUniqueViolation = (e: unknown) => e instanceof Error && /UNIQUE constraint failed/i.test(e.message);

/** Text from a request, spaces tidied: `what` names it in errors ("a list name"). Empty is refused when `required`. */
export function cleanText(value: unknown, what: string, max: number, required: boolean): string {
  if (value !== undefined && value !== null && typeof value !== 'string') throw new AppError(400, `${what} must be text`);
  const clean = (value ?? '').trim().replace(/\s+/g, ' ');
  if (required && !clean) throw new AppError(400, `${what} can't be empty`);
  if (clean.length > max) throw new AppError(400, `${what} can be at most ${max} characters`);
  return clean;
}
