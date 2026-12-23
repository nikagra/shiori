import { pickList } from '../shared/lists';
import { DIRECTIONS, graduate, Rating, State, type Direction } from '../shared/scheduler';
import { graduationGrade, MAX_PAGE_WORDS, PAGE_READY, type PageStage } from '../shared/pageSession';
import { type WordState as WordStatus } from '../shared/wordSearch';
import { graduateCard, isNotGraduating, logReview } from './cards';
import { AppError, IN_LIST, iso, isUniqueViolation, LIST_IDS, listIds, toWord, type Word, type WordRow } from './db';
import { listInfo } from './lists';

// Pages of words: making, changing and drilling them.

export interface PageSummary {
  id: number;
  number: number;
  stage: PageStage;
  wordCount: number;
  createdAt: string;
  listId: number | null;
  listName: string | null;
}

/** Drill misses for one word of a page, by step and direction. */
export interface DrillMisses {
  step1: Record<Direction, number>;
  step2: Record<Direction, number>;
}

export interface PageDetail extends PageSummary {
  words: (Word & { position: number; misses: DrillMisses })[];
}

/** Misses a client sends for one card when it finishes a drill step. */
export interface CardMisses {
  wordId: number;
  direction: Direction;
  misses: number;
}

/** Most misses stored for one card in one step, so a stuck client can't send nonsense. */
const MAX_MISSES = 99;

/** SQL: the word can go on a page (PAGE_READY). */
const PICKABLE = `status IN (${PAGE_READY.map((s) => `'${s}'`).join(', ')})`;

/**
 * SQL for a word that goes on a page: word ? (in list ?), or NULL if it
 * just became unpickable (checked, set aside or put on another page), which
 * fails the NOT NULL on page_words.word_id and rolls the whole batch back.
 */
const PICKED_WORD = `(SELECT id FROM words w WHERE id = ? AND ${IN_LIST} AND ${PICKABLE})`;

/** SQL: the next words waiting in list ?, in its order (bind the list, then how many). */
const NEXT_WAITING = `SELECT w.id FROM words w JOIN list_words m ON m.word_id = w.id AND m.list_id = ? WHERE w.status = 'inbox' ORDER BY m.position LIMIT ?`;

/** A word put on a page from list ? is paced by that list from now on. */
const ON_PAGE_FROM = `status = 'on_page', list_id = ?`;

/** A batch that put words on a page failed because one of them changed in between. */
const wordsTakenMeanwhile = (e: unknown) =>
  e instanceof Error && /(UNIQUE|NOT NULL) constraint failed/i.test(e.message) && new AppError(409, 'those words were just put on another page or changed; try again');

/**
 * Starts a page from one list: the one given, or the one furthest behind its
 * pace (pickList). A page never mixes lists, so its words stay one group.
 * With `wordIds`, the page holds those words in that order (waiting or still
 * to check, all from one list); otherwise the next waiting ones.
 */
export async function createPage(db: D1Database, size: number, listId: number | null, now: Date, wordIds?: number[]): Promise<PageDetail> {
  if (!Number.isInteger(size) || size < 1 || size > MAX_PAGE_WORDS) throw new AppError(400, `page size must be 1–${MAX_PAGE_WORDS}`);
  if (wordIds) {
    if (wordIds.length === 0) throw new AppError(400, 'pick at least one word');
    if (wordIds.length > size) throw new AppError(400, `a page holds at most ${size} words`);
    if (new Set(wordIds).size !== wordIds.length) throw new AppError(400, 'a word can be on a page only once');
  }
  const lists = await listInfo(db, now);
  if (wordIds) {
    const placeholders = wordIds.map(() => '?').join(', ');
    const picked = await db
      .prepare(`SELECT w.id, w.status, ${LIST_IDS()} AS list_ids FROM words w WHERE w.id IN (${placeholders})`)
      .bind(...wordIds)
      .all<{ id: number; status: WordStatus; list_ids: string | null }>();
    if (picked.results.length !== wordIds.length) throw new AppError(404, 'word not found');
    // The lists every picked word is in: the page comes from the one given, or the first open one of them.
    const memberOf = picked.results.map((w) => listIds(w.list_ids));
    const shared = memberOf[0].filter((id) => memberOf.every((m) => m.includes(id))).sort((a, b) => Number(lists.find((l) => l.id === a)?.archived) - Number(lists.find((l) => l.id === b)?.archived) || a - b);
    if (listId !== null && !shared.includes(listId)) throw new AppError(400, shared.length ? 'those words are in another list' : 'a page takes its words from one list');
    if (listId === null && shared.length === 0) throw new AppError(400, 'a page takes its words from one list');
    listId ??= shared[0];
    if (picked.results.some((w) => !PAGE_READY.includes(w.status))) {
      throw new AppError(409, 'only words waiting or still to check can go on a new page');
    }
  }
  if (listId === null) {
    listId = pickList(lists);
    if (listId === null) {
      throw new AppError(409, lists.some((l) => l.inbox > 0 && !l.archived) ? 'every list with words waiting is paused; pick one' : 'no words waiting for a page');
    }
  } else {
    const list = lists.find((l) => l.id === listId);
    if (!list) throw new AppError(404, 'list not found');
    if (list.archived) throw new AppError(409, 'that list is archived');
  }
  const ids =
    wordIds ??
    (
      await db
        .prepare(NEXT_WAITING)
        .bind(listId, size)
        .all<{ id: number }>()
    ).results.map((w) => w.id);
  if (ids.length === 0) throw new AppError(409, 'no words from that list are waiting for a page');
  // One batch: a failure leaves no empty page behind. The new page is the one
  // with the highest number, inside the batch's transaction.
  const newPage = '(SELECT id FROM pages WHERE number = (SELECT MAX(number) FROM pages))';
  try {
    await db.batch([
      db
        .prepare(`INSERT INTO pages (number, stage, list_id, created_at) VALUES ((SELECT IFNULL(MAX(number), 0) + 1 FROM pages), 'ordered', ?, ?)`)
        .bind(listId, iso(now)),
      ...ids.flatMap((id, i) => [
        db.prepare(`INSERT INTO page_words (page_id, word_id, position) VALUES (${newPage}, ${PICKED_WORD}, ?)`).bind(id, listId, i),
        db.prepare(`UPDATE words SET ${ON_PAGE_FROM}, updated_at = ? WHERE id = ?`).bind(listId, iso(now), id),
      ]),
    ]);
  } catch (e) {
    throw wordsTakenMeanwhile(e) || e;
  }
  const created = await db.prepare('SELECT MAX(id) AS id FROM pages').first<{ id: number }>();
  return getPage(db, created!.id);
}

export interface PageWordChange {
  /** The word to take off the page; null adds a word at the end instead. */
  wordId: number | null;
  /** The word that takes its place: one you picked, the list's next waiting word, or none (the page gets shorter). */
  replacement: number | 'next' | null;
  /** The word taken off is set aside instead of going back to waiting. */
  setAside?: boolean;
}

/**
 * Changes one word of a new page (still in step 1): swaps it for another
 * word from the page's list, takes it off, or adds a word. The word taken off
 * goes back to waiting, or is set aside. Positions stay 0…n-1 with no gaps.
 */
export async function changePageWord(db: D1Database, pageId: number, change: PageWordChange, now: Date): Promise<PageDetail> {
  const page = await getPage(db, pageId);
  if (page.stage !== 'ordered') throw new AppError(409, 'only a page still in step 1 can change its words');
  if (page.listId === null) throw new AppError(409, 'this page has no list');
  const listId = page.listId;
  const out = change.wordId === null ? null : page.words.find((w) => w.id === change.wordId);
  if (change.wordId !== null && !out) throw new AppError(404, 'that word is not on this page');
  if (!out && change.replacement === null) throw new AppError(400, 'pick a word to add');
  if (!out && page.words.length >= MAX_PAGE_WORDS) throw new AppError(409, `a page holds at most ${MAX_PAGE_WORDS} words`);
  if (out && change.replacement === null && page.words.length === 1) throw new AppError(409, 'this is the last word on the page; delete the page instead');

  let incoming: number | null = null;
  if (change.replacement === 'next') {
    const next = await db.prepare(NEXT_WAITING).bind(listId, 1).first<{ id: number }>();
    if (!next) throw new AppError(409, `no other words from ${page.listName ?? 'this list'} are waiting`);
    incoming = next.id;
  } else if (change.replacement !== null) {
    if (!Number.isInteger(change.replacement)) throw new AppError(400, 'replacement must be a word id, "next" or null');
    const word = await db
      .prepare(`SELECT w.status, ${IN_LIST} AS in_list FROM words w WHERE w.id = ?`)
      .bind(listId, change.replacement)
      .first<{ status: WordStatus; in_list: number }>();
    if (!word) throw new AppError(404, 'word not found');
    if (!word.in_list) throw new AppError(400, `a page takes its words from one list: pick one from ${page.listName ?? 'its list'}`);
    if (!PAGE_READY.includes(word.status)) throw new AppError(409, 'only a word waiting or still to check can go on the page');
    incoming = change.replacement;
  }

  // One batch, guarded on what was checked above: the page is still in step 1,
  // the word taken off is still on it, the word put on can still go on a page.
  // The first statement makes the change; when it finds nothing to change (the
  // other device got there first), the guarded rest does nothing either. A
  // word put on that changed meanwhile is NULL, which fails the NOT NULL on
  // page_words.word_id and rolls the whole batch back.
  const stillNew = `EXISTS (SELECT 1 FROM pages WHERE id = ? AND stage = 'ordered')`;
  const stmts: D1PreparedStatement[] = [];
  if (out && incoming !== null) {
    // The new word takes the old one's spot, wherever that is now.
    stmts.push(db.prepare(`UPDATE page_words SET word_id = ${PICKED_WORD} WHERE page_id = ? AND word_id = ? AND ${stillNew}`).bind(incoming, listId, pageId, out.id, pageId));
  } else if (out) {
    stmts.push(db.prepare(`DELETE FROM page_words WHERE page_id = ? AND word_id = ? AND position = ? AND ${stillNew}`).bind(pageId, out.id, out.position, pageId));
    // Close the gap, in two steps so no two words share a position on the way.
    // Only if this word's spot was emptied just now.
    const emptied = `NOT EXISTS (SELECT 1 FROM page_words WHERE page_id = ? AND position = ?) AND NOT EXISTS (SELECT 1 FROM page_words WHERE word_id = ?)`;
    stmts.push(
      db.prepare(`UPDATE page_words SET position = -position WHERE page_id = ? AND position > ? AND ${emptied}`).bind(pageId, out.position, pageId, out.position, out.id),
      db.prepare(`UPDATE page_words SET position = -position - 1 WHERE page_id = ? AND position < 0`).bind(pageId),
    );
  } else {
    // At the end of the page as it is now.
    const count = `(SELECT COUNT(*) FROM page_words WHERE page_id = ?)`;
    stmts.push(
      db
        .prepare(`INSERT INTO page_words (page_id, word_id, position) SELECT ?, ${PICKED_WORD}, ${count} WHERE ${stillNew} AND ${count} < ?`)
        .bind(pageId, incoming, listId, pageId, pageId, pageId, MAX_PAGE_WORDS),
    );
  }
  if (out) {
    stmts.push(
      db
        .prepare(`UPDATE words SET status = ?, updated_at = ? WHERE id = ? AND status = 'on_page' AND NOT EXISTS (SELECT 1 FROM page_words WHERE word_id = ?)`)
        .bind(change.setAside ? 'ignored' : 'inbox', iso(now), out.id, out.id),
    );
  }
  if (incoming !== null) {
    stmts.push(
      db
        .prepare(`UPDATE words SET ${ON_PAGE_FROM}, updated_at = ? WHERE id = ? AND EXISTS (SELECT 1 FROM page_words WHERE word_id = ? AND page_id = ?)`)
        .bind(listId, iso(now), incoming, incoming, pageId),
    );
  }
  let results: D1Result[];
  try {
    results = await db.batch(stmts);
  } catch (e) {
    throw wordsTakenMeanwhile(e) || e;
  }
  if (!results[0]?.meta.changes) throw new AppError(409, 'this page just changed elsewhere; reload and try again');
  return getPage(db, pageId);
}

/**
 * Deletes a page. Words on an unfinished page go back to waiting. A learned
 * page's words stay in review with their history; only the page goes.
 */
export async function deletePage(db: D1Database, id: number, now: Date): Promise<void> {
  const page = await getPage(db, id);
  // Guarded on the stage seen here, so a page graduated in between (on the
  // other device) isn't emptied as if it were unfinished.
  const sameStage = `EXISTS (SELECT 1 FROM pages WHERE id = ? AND stage = ?)`;
  const stmts: D1PreparedStatement[] = [];
  if (page.stage !== 'graduated') {
    stmts.push(
      db
        .prepare(`UPDATE words SET status = 'inbox', updated_at = ? WHERE id IN (SELECT word_id FROM page_words WHERE page_id = ?) AND status = 'on_page' AND ${sameStage}`)
        .bind(iso(now), id, id, page.stage),
    );
  }
  stmts.push(
    db.prepare(`DELETE FROM page_words WHERE page_id = ? AND ${sameStage}`).bind(id, id, page.stage),
    db.prepare(`DELETE FROM pages WHERE id = ? AND stage = ?`).bind(id, page.stage),
  );
  const results = await db.batch(stmts);
  if (!results.at(-1)?.meta.changes) throw new AppError(409, 'this page just changed elsewhere; reload and try again');
}

interface PageRow {
  id: number;
  number: number;
  stage: PageStage;
  created_at: string;
  word_count: number;
  list_id: number | null;
  list_name: string | null;
}

const toSummary = (r: PageRow): PageSummary => ({
  id: r.id,
  number: r.number,
  stage: r.stage,
  wordCount: r.word_count,
  createdAt: r.created_at,
  listId: r.list_id,
  listName: r.list_name,
});

const PAGE_COLUMNS = `p.*, (SELECT COUNT(*) FROM page_words pw WHERE pw.page_id = p.id) AS word_count,
  (SELECT name FROM lists l WHERE l.id = p.list_id) AS list_name`;

export async function listPages(db: D1Database): Promise<PageSummary[]> {
  const rows = await db
    .prepare(
      `SELECT ${PAGE_COLUMNS} FROM pages p ORDER BY p.number DESC`,
    )
    .all<PageRow>();
  return rows.results.map(toSummary);
}

export async function getPage(db: D1Database, id: number): Promise<PageDetail> {
  const page = await db
    .prepare(
      `SELECT ${PAGE_COLUMNS} FROM pages p WHERE p.id = ?`,
    )
    .bind(id)
    .first<PageRow>();
  if (!page) throw new AppError(404, 'page not found');
  const words = await db
    .prepare(
      `SELECT w.*, pw.position, pw.ordered_misses_jp_en, pw.ordered_misses_en_jp, pw.shuffled_misses_jp_en, pw.shuffled_misses_en_jp
       FROM page_words pw JOIN words w ON w.id = pw.word_id
       WHERE pw.page_id = ? ORDER BY pw.position`,
    )
    .bind(id)
    .all<WordRow & { position: number; ordered_misses_jp_en: number; ordered_misses_en_jp: number; shuffled_misses_jp_en: number; shuffled_misses_en_jp: number }>();
  return {
    ...toSummary(page),
    words: words.results.map((r) => ({
      ...toWord(r),
      position: r.position,
      misses: {
        step1: { jp_en: r.ordered_misses_jp_en, en_jp: r.ordered_misses_en_jp },
        step2: { jp_en: r.shuffled_misses_jp_en, en_jp: r.shuffled_misses_en_jp },
      },
    })),
  };
}

/** Checks the misses a client sent: cards of this page, each once. */
function cleanMisses(page: PageDetail, misses: CardMisses[]): CardMisses[] {
  const ids = new Set(page.words.map((w) => w.id));
  const seen = new Set<string>();
  return misses.map((m) => {
    const key = `${m.wordId}:${m.direction}`;
    if (!ids.has(m.wordId)) throw new AppError(400, `word ${m.wordId} is not on this page`);
    if (!DIRECTIONS.includes(m.direction)) throw new AppError(400, 'direction must be jp_en or en_jp');
    if (!Number.isInteger(m.misses) || m.misses < 0) throw new AppError(400, 'misses must be a whole number');
    if (seen.has(key)) throw new AppError(400, `misses for ${key} sent twice`);
    seen.add(key);
    return { ...m, misses: Math.min(m.misses, MAX_MISSES) };
  });
}

/** The grade a card graduates with, from its step 2 misses (graduationGrade). */
const GRADUATION_RATING = { good: Rating.Good, hard: Rating.Hard, again: Rating.Again } as const;

/**
 * Marks a drill stage as finished, with the misses of that step. Finishing
 * "shuffled" graduates the page: each card starts review graded by its step 2
 * misses (right first time Good, one miss Hard, more Again).
 */
export async function completeStage(
  db: D1Database,
  id: number,
  finished: 'ordered' | 'shuffled',
  nextDayStart: Date,
  now: Date,
  misses: CardMisses[] = [],
): Promise<PageDetail> {
  const page = await getPage(db, id);
  if (page.stage !== finished) return page; // already past this stage (e.g. a retried request)
  const clean = cleanMisses(page, misses);
  // Guarded on the stage, so a retry (or the other device) can't record them twice.
  const recordMisses = clean.map((m) =>
    db
      .prepare(
        `UPDATE page_words SET ${finished}_misses_${m.direction} = ?
         WHERE page_id = ? AND word_id = ? AND (SELECT stage FROM pages WHERE id = ?) = ?`,
      )
      .bind(m.misses, id, m.wordId, id, finished),
  );
  if (finished === 'ordered') {
    await db.batch([...recordMisses, db.prepare(`UPDATE pages SET stage = 'shuffled' WHERE id = ? AND stage = 'ordered'`).bind(id)]);
    return getPage(db, id);
  }
  const missed = new Map(clean.map((m) => [`${m.wordId}:${m.direction}`, m.misses]));
  // One batch, so a page never ends up half graduated. It starts by failing
  // (a NULL word on the page) if the page left step 2 meanwhile: a retry, or
  // the other device. Cards of a word on its second page are updated, not
  // inserted, so a UNIQUE failure can't be relied on for that.
  try {
    await db.batch([
      db
        .prepare(`INSERT INTO page_words (page_id, word_id, position) SELECT ?, NULL, -1 WHERE (SELECT stage FROM pages WHERE id = ?) != 'shuffled'`)
        .bind(id, id),
      ...recordMisses,
      ...page.words.flatMap((w) =>
        DIRECTIONS.flatMap((direction) => {
          const rating = GRADUATION_RATING[graduationGrade(missed.get(`${w.id}:${direction}`) ?? 0)];
          return [
            graduateCard(db, id, w.id, direction, graduate(now, nextDayStart, rating), now),
            logReview(db, { card: direction, wordId: w.id, kind: 'graduation', rating, stateBefore: State.New, correct: rating !== Rating.Again }, now),
          ];
        }),
      ),
      db.prepare(`UPDATE pages SET stage = 'graduated', graduated_at = ? WHERE id = ?`).bind(iso(now), id),
      db
        .prepare(`UPDATE words SET status = 'graduated', updated_at = ? WHERE id IN (SELECT word_id FROM page_words WHERE page_id = ?)`)
        .bind(iso(now), id),
    ]);
  } catch (e) {
    // Another request graduated it first (a retry, or the other device).
    if (!isUniqueViolation(e) && !isNotGraduating(e)) throw e;
  }
  return getPage(db, id);
}
