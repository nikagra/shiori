import { isKanjiCharacter } from '../shared/furigana';
import { MAX_HOOK } from '../shared/study';
import { AppError, iso, toWord, type Word, type WordRow } from './db';

// A kanji's page: your words with it and your memory hook.

/** One of your words written with a kanji, with its list's name. */
export interface KanjiWord extends Word {
  listName: string | null;
}

/** At most this many of your words show on a kanji's page. */
const KANJI_WORDS = 200;

/** The kanji in the address: exactly one. */
export function kanjiParam(value: string | undefined): string {
  const chars = [...(value ?? '')];
  if (chars.length !== 1 || !isKanjiCharacter(chars[0])) throw new AppError(400, 'not a kanji');
  return chars[0];
}

/** Your words written with this kanji: learned first, then on a page, waiting, to check, set aside; each in list order. */
export async function wordsWithKanji(db: D1Database, literal: string): Promise<KanjiWord[]> {
  const rows = await db
    .prepare(
      `SELECT w.*, l.name AS list_name FROM words w LEFT JOIN lists l ON l.id = w.list_id
       WHERE instr(w.kanji, ?) > 0
       ORDER BY CASE w.status WHEN 'graduated' THEN 0 WHEN 'on_page' THEN 1 WHEN 'inbox' THEN 2 WHEN 'unverified' THEN 3 ELSE 4 END, w.source_order
       LIMIT ${KANJI_WORDS}`,
    )
    .bind(literal)
    .all<WordRow & { list_name: string | null }>();
  return rows.results.map((r) => ({ ...toWord(r), listName: r.list_name }));
}

/** Your memory hook for a kanji, or null. */
export async function kanjiHook(db: D1Database, literal: string): Promise<string | null> {
  const row = await db.prepare('SELECT hook FROM kanji WHERE literal = ?').bind(literal).first<{ hook: string | null }>();
  return row?.hook ?? null;
}

/** Saves (or with null or blank, clears) your memory hook for a kanji. Returns it as saved. */
export async function setKanjiHook(db: D1Database, literal: string, hook: unknown, now: Date): Promise<string | null> {
  const text = hook === null ? '' : typeof hook === 'string' ? hook.trim() : null;
  if (text === null) throw new AppError(400, 'hook must be text');
  if ([...text].length > MAX_HOOK) throw new AppError(400, `a hook is at most ${MAX_HOOK} characters`);
  await db
    .prepare(
      `INSERT INTO kanji (literal, hook, created_at, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (literal) DO UPDATE SET hook = excluded.hook, updated_at = excluded.updated_at`,
    )
    .bind(literal, text || null, iso(now), iso(now))
    .run();
  return text || null;
}
