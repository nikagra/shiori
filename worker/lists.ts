import { DEFAULT_WEIGHT, MAX_NAME, MAX_PAGES_PER_WEEK, pickList, RECENT_DAYS, WEIGHT_RANGE } from '../shared/lists';
import { State } from '../shared/scheduler';
import { type WordState as WordStatus } from '../shared/wordSearch';
import { AppError, cleanText, daysBefore, iso, isUniqueViolation } from './db';
import { todaysQueue } from './review';

// Word lists and their pace.

export interface ListRow {
  id: number;
  name: string;
  weight: number;
  pages_per_week: number | null;
  paused: number;
  focus_until: string | null;
  archived_at: string | null;
}

export const toPace = (l: ListRow, at: Date) => ({
  weight: l.weight,
  paused: l.paused === 1,
  archived: l.archived_at !== null,
  focused: l.focus_until !== null && l.focus_until > iso(at),
});

export interface ListSummary {
  id: number;
  name: string;
  weight: number;
  pagesPerWeek: number | null;
  paused: boolean;
  /** Focused (boosted) until this time, or null. */
  focusUntil: string | null;
  focused: boolean;
  archived: boolean;
  /** relearn: of the words waiting, those put back for a new page (leeches): they go first. */
  counts: { toCheck: number; inbox: number; relearn: number; onPage: number; learned: number; ignored: number };
  pagesThisWeek: number;
  /** New review cards this list gets today: already met plus still to come. */
  newToday: number;
  /** "New page" without a list picks this one. */
  next: boolean;
}

/** Every list with what pickList needs. */
export async function listInfo(db: D1Database, now: Date) {
  const [lists, words, pages, relearning] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT * FROM lists ORDER BY id'),
    db.prepare('SELECT m.list_id, w.status, COUNT(*) AS n FROM list_words m JOIN words w ON w.id = m.word_id GROUP BY m.list_id, w.status'),
    db
      .prepare('SELECT list_id, SUM(created_at >= ?) AS week, SUM(created_at >= ?) AS recent FROM pages GROUP BY list_id')
      .bind(iso(daysBefore(now, 7)), iso(daysBefore(now, RECENT_DAYS))),
    // Waiting words with cards were learned once: put back for a new page.
    db.prepare(
      `SELECT m.list_id, COUNT(*) AS n FROM list_words m JOIN words w ON w.id = m.word_id
       WHERE w.status = 'inbox' AND EXISTS (SELECT 1 FROM cards c WHERE c.word_id = w.id) GROUP BY m.list_id`,
    ),
  ]);
  const relearn = (id: number) => (relearning.results as { list_id: number; n: number }[]).find((r) => r.list_id === id)?.n ?? 0;
  const count = (id: number, status: WordStatus) =>
    (words.results as { list_id: number; status: WordStatus; n: number }[]).find((r) => r.list_id === id && r.status === status)?.n ?? 0;
  const paged = (id: number) => (pages.results as { list_id: number; week: number; recent: number }[]).find((r) => r.list_id === id);
  return (lists.results as unknown as ListRow[]).map((l) => ({
    ...toPace(l, now),
    row: l,
    id: l.id,
    inbox: count(l.id, 'inbox'),
    pagesPerWeek: l.pages_per_week,
    pagesThisWeek: paged(l.id)?.week ?? 0,
    pagesRecent: paged(l.id)?.recent ?? 0,
    counts: { toCheck: count(l.id, 'unverified'), inbox: count(l.id, 'inbox'), relearn: relearn(l.id), onPage: count(l.id, 'on_page'), learned: count(l.id, 'graduated'), ignored: count(l.id, 'ignored') },
  }));
}

export async function listLists(db: D1Database, dayStart: Date, dayEnd: Date, now: Date): Promise<ListSummary[]> {
  const info = await listInfo(db, now);
  const { queue, introduced } = await todaysQueue(db, dayStart, dayEnd);
  const next = pickList(info);
  return info.map((l) => ({
    id: l.id,
    name: l.row.name,
    weight: l.weight,
    pagesPerWeek: l.pagesPerWeek,
    paused: l.paused,
    focusUntil: l.focused ? l.row.focus_until : null,
    focused: l.focused,
    archived: l.archived,
    counts: l.counts,
    pagesThisWeek: l.pagesThisWeek,
    newToday: (introduced.get(l.id) ?? 0) + queue.filter((c) => c.listId === l.id && c.state === State.New).length,
    next: l.id === next,
  }));
}

const cleanName = (name: unknown) => cleanText(name, 'a list name', MAX_NAME, true);

export async function getListRow(db: D1Database, id: number): Promise<ListRow> {
  const row = await db.prepare('SELECT * FROM lists WHERE id = ?').bind(id).first<ListRow>();
  if (!row) throw new AppError(404, 'list not found');
  return row;
}

const nameTaken = (e: unknown) => isUniqueViolation(e) && new AppError(409, 'there is already a list with that name');

export async function createList(db: D1Database, name: unknown, now: Date): Promise<{ id: number; name: string }> {
  const clean = cleanName(name);
  try {
    const row = await db
      .prepare('INSERT INTO lists (name, weight, created_at, updated_at) VALUES (?, ?, ?, ?) RETURNING id, name')
      .bind(clean, DEFAULT_WEIGHT, iso(now), iso(now))
      .first<{ id: number; name: string }>();
    return row!;
  } catch (e) {
    throw nameTaken(e) || e;
  }
}

/** Finds a list by name, for old clients that import with a label instead of a list id. */
export async function listIdByName(db: D1Database, name: string): Promise<number> {
  const row = await db.prepare('SELECT id FROM lists WHERE name = ?').bind(name.trim()).first<{ id: number }>();
  if (!row) throw new AppError(404, `no list called ${name}`);
  return row.id;
}

export interface ListChanges {
  name?: unknown;
  weight?: unknown;
  pagesPerWeek?: unknown;
  paused?: unknown;
  focusUntil?: unknown;
  archived?: unknown;
}

/**
 * Renames, re-weights, pauses, focuses or archives a list. Focus is on one
 * list at a time, so focusing one ends any other focus; archiving ends it too.
 */
export async function updateList(db: D1Database, id: number, changes: ListChanges, now: Date): Promise<void> {
  const row = await getListRow(db, id);
  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  const set = (col: string, value: string | number | null) => {
    sets.push(`${col} = ?`);
    values.push(value);
  };
  const stmts: D1PreparedStatement[] = [];
  if (changes.name !== undefined) set('name', cleanName(changes.name));
  if (changes.weight !== undefined) {
    const w = Number(changes.weight);
    if (!Number.isInteger(w) || w < WEIGHT_RANGE[0] || w > WEIGHT_RANGE[1]) throw new AppError(400, `weight must be ${WEIGHT_RANGE[0]}–${WEIGHT_RANGE[1]}`);
    set('weight', w);
  }
  if (changes.pagesPerWeek !== undefined) {
    const p = changes.pagesPerWeek === null ? null : Number(changes.pagesPerWeek);
    if (p !== null && (!Number.isInteger(p) || p < 1 || p > MAX_PAGES_PER_WEEK)) throw new AppError(400, `pagesPerWeek must be 1–${MAX_PAGES_PER_WEEK} or null`);
    set('pages_per_week', p);
  }
  if (changes.paused !== undefined) {
    if (typeof changes.paused !== 'boolean') throw new AppError(400, 'paused must be true or false');
    set('paused', changes.paused ? 1 : 0);
  }
  const archiving = changes.archived === true;
  if (changes.archived !== undefined) {
    if (typeof changes.archived !== 'boolean') throw new AppError(400, 'archived must be true or false');
    set('archived_at', changes.archived ? (row.archived_at ?? iso(now)) : null);
  }
  if (archiving && !row.archived_at) {
    // Its words that are in an open list too are paced by that one from now on.
    stmts.push(
      db
        .prepare(
          `UPDATE words SET list_id = (SELECT m.list_id FROM list_words m JOIN lists l ON l.id = m.list_id
             WHERE m.word_id = words.id AND m.list_id != ?1 AND l.archived_at IS NULL ORDER BY m.position LIMIT 1)
           WHERE list_id = ?1 AND status != 'on_page'
             AND EXISTS (SELECT 1 FROM list_words m JOIN lists l ON l.id = m.list_id WHERE m.word_id = words.id AND m.list_id != ?1 AND l.archived_at IS NULL)`,
        )
        .bind(id),
    );
  }
  if (changes.focusUntil !== undefined) {
    let until: string | null = null;
    if (changes.focusUntil !== null) {
      const d = new Date(String(changes.focusUntil));
      if (Number.isNaN(d.getTime())) throw new AppError(400, 'focusUntil must be an ISO date or null');
      if (d <= now) throw new AppError(400, 'focusUntil must be in the future');
      if (archiving || (row.archived_at && changes.archived !== false)) throw new AppError(409, 'an archived list cannot be focused');
      until = iso(d);
      stmts.push(db.prepare('UPDATE lists SET focus_until = NULL, updated_at = ? WHERE id != ? AND focus_until IS NOT NULL').bind(iso(now), id));
    }
    set('focus_until', until);
  } else if (archiving) {
    set('focus_until', null);
  }
  if (sets.length === 0) return;
  set('updated_at', iso(now));
  stmts.push(db.prepare(`UPDATE lists SET ${sets.join(', ')} WHERE id = ?`).bind(...values, id));
  try {
    await db.batch(stmts);
  } catch (e) {
    throw nameTaken(e) || e;
  }
}

/** Moves every word and page of one list into another, then removes the first. */
export async function mergeList(db: D1Database, id: number, into: number, now: Date): Promise<void> {
  if (id === into) throw new AppError(400, 'a list cannot be merged into itself');
  await getListRow(db, id);
  await getListRow(db, into);
  await db.batch([
    // A word in both keeps its place in the list it's merged into.
    db.prepare('INSERT OR IGNORE INTO list_words (list_id, word_id, position, added_at) SELECT ?, word_id, position, added_at FROM list_words WHERE list_id = ?').bind(into, id),
    db.prepare('DELETE FROM list_words WHERE list_id = ?').bind(id),
    db.prepare('UPDATE words SET list_id = ?, updated_at = ? WHERE list_id = ?').bind(into, iso(now), id),
    db.prepare('UPDATE pages SET list_id = ? WHERE list_id = ?').bind(into, id),
    db.prepare('UPDATE kanji_courses SET list_id = ? WHERE list_id = ?').bind(into, id),
    db.prepare('DELETE FROM lists WHERE id = ?').bind(id),
  ]);
}

/** Deletes a list with no words. One with words is merged or archived instead. */
export async function deleteList(db: D1Database, id: number): Promise<void> {
  await getListRow(db, id);
  const used = await db
    .prepare('SELECT (SELECT COUNT(*) FROM list_words WHERE list_id = ?) + (SELECT COUNT(*) FROM words WHERE list_id = ?) + (SELECT COUNT(*) FROM pages WHERE list_id = ?) AS n')
    .bind(id, id, id)
    .first<{ n: number }>();
  if (used!.n > 0) throw new AppError(409, 'this list has words; merge it into another list or archive it instead');
  await db.batch([db.prepare('UPDATE kanji_courses SET list_id = NULL WHERE list_id = ?').bind(id), db.prepare('DELETE FROM lists WHERE id = ?').bind(id)]);
}
