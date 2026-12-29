import type { FileWord } from '../shared/fileWords';
import {
  checkChapter,
  chapterKey,
  READING_KINDS,
  type ChapterInput,
  type Chapter,
  type ChapterSummary,
  type GrammarNote,
  type ReadingKind,
} from '../shared/reading';
import { AppError, iso } from './db';
import { withYours } from './fileWords';

// Reading manga and books (shared/reading.ts; migration 0023_reading).
// Chapters come from a file; Shiori keeps the page you're on.

interface ChapterRow {
  id: number;
  kind: ReadingKind;
  work: string;
  volume: number | null;
  chapter: number;
  title: string;
  pages: number;
  at_page: number;
  finished_at: string | null;
}

const SUMMARY_SQL = `SELECT c.id, c.kind, c.work, c.volume, c.chapter, c.title, c.at_page, c.finished_at,
    (SELECT COUNT(*) FROM reading_pages p WHERE p.chapter_id = c.id) AS pages
  FROM reading_chapters c`;

const toSummary = (r: ChapterRow): ChapterSummary => ({
  id: r.id,
  kind: r.kind,
  work: r.work,
  volume: r.volume,
  chapter: r.chapter,
  title: r.title,
  pages: r.pages,
  at: Math.min(r.at_page, Math.max(0, r.pages - 1)),
  finishedAt: r.finished_at,
});

/** Every chapter, by work, volume and chapter. */
export async function listChapters(db: D1Database): Promise<ChapterSummary[]> {
  const rows = await db.prepare(`${SUMMARY_SQL} ORDER BY c.work COLLATE NOCASE, IFNULL(c.volume, 0), c.chapter`).all<ChapterRow>();
  return rows.results.map(toSummary);
}

/**
 * Adds chapters, or updates one of the same work, volume and chapter: its
 * pages and bubbles are the file's, the page you're on stays. All in one batch.
 */
export async function saveChapters(db: D1Database, input: unknown, now: Date): Promise<{ added: number; updated: number }> {
  const list = (input as { chapters?: unknown } | null)?.chapters;
  if (!Array.isArray(list) || list.length === 0) throw new AppError(400, 'the file has no chapters');
  const chapters: ChapterInput[] = list.map((raw, i) => {
    const { chapter, problems } = checkChapter(raw, list.length > 1 ? `chapter ${i + 1}` : 'chapter');
    if (!chapter) throw new AppError(400, problems[0]);
    return chapter;
  });
  const keys = chapters.map(chapterKey);
  if (new Set(keys).size !== keys.length) throw new AppError(400, 'the same chapter is in the file twice');
  const existing = await db
    .prepare("SELECT work || '|' || IFNULL(volume, '') || '|' || chapter AS key FROM reading_chapters WHERE key IN (SELECT value FROM json_each(?))")
    .bind(JSON.stringify(keys))
    .all<{ key: string }>();
  const updated = existing.results.length;

  const statements: D1PreparedStatement[] = [];
  for (const c of chapters) {
    statements.push(
      db
        .prepare(
          `INSERT INTO reading_chapters (kind, work, volume, chapter, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (work, IFNULL(volume, 0), chapter) DO UPDATE SET kind = excluded.kind, title = excluded.title, updated_at = excluded.updated_at`,
        )
        .bind(c.kind, c.work, c.volume, c.chapter, c.title, iso(now), iso(now)),
    );
    const id = '(SELECT id FROM reading_chapters WHERE work = ? AND IFNULL(volume, 0) = IFNULL(?, 0) AND chapter = ?)';
    const which = [c.work, c.volume, c.chapter];
    statements.push(db.prepare(`DELETE FROM reading_bubbles WHERE chapter_id = ${id}`).bind(...which));
    statements.push(db.prepare(`DELETE FROM reading_pages WHERE chapter_id = ${id}`).bind(...which));
    c.pages.forEach((p, page) => {
      statements.push(db.prepare(`INSERT INTO reading_pages (chapter_id, page, label) VALUES (${id}, ?, ?)`).bind(...which, page, p.label));
      p.bubbles.forEach((b, position) =>
        statements.push(
          db
            .prepare(`INSERT INTO reading_bubbles (chapter_id, page, position, text, translation, words, grammar) VALUES (${id}, ?, ?, ?, ?, ?, ?)`)
            .bind(...which, page, position, b.text, b.translation, b.words.length ? JSON.stringify(b.words) : null, b.grammar.length ? JSON.stringify(b.grammar) : null),
        ),
      );
    });
  }
  await db.batch(statements);
  return { added: chapters.length - updated, updated };
}

/** A chapter with its pages and bubbles, each word with the one you have for it (Manga or Books when it's there). */
export async function getChapter(db: D1Database, id: number): Promise<Chapter> {
  const row = await db.prepare(`${SUMMARY_SQL} WHERE c.id = ?`).bind(id).first<ChapterRow>();
  if (!row) throw new AppError(404, 'chapter not found');
  const [pages, bubbles] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT page, label FROM reading_pages WHERE chapter_id = ? ORDER BY page').bind(id),
    db.prepare('SELECT page, text, translation, words, grammar FROM reading_bubbles WHERE chapter_id = ? ORDER BY page, position').bind(id),
  ]);
  const rows = bubbles.results as { page: number; text: string; translation: string; words: string | null; grammar: string | null }[];
  const parsed = rows.map((b) => ({ ...b, words: b.words ? (JSON.parse(b.words) as FileWord[]) : [], grammar: b.grammar ? (JSON.parse(b.grammar) as GrammarNote[]) : [] }));
  // One look-up for the whole chapter's words.
  const all = await withYours(
    db,
    parsed.flatMap((b) => b.words),
    READING_KINDS[row.kind],
  );
  let next = 0;
  const shown = parsed.map((b) => ({ ...b, words: b.words.map(() => all[next++]) }));
  return {
    ...toSummary(row),
    pageList: (pages.results as { page: number; label: string | null }[]).map((p) => ({
      label: p.label,
      bubbles: shown.filter((b) => b.page === p.page).map(({ text, translation, words, grammar }) => ({ text, translation, words, grammar })),
    })),
  };
}

/** Keeps the page you're on; with `done` (Chapter done, on its last page), the chapter is read. */
export async function setPage(db: D1Database, id: number, value: unknown, done: boolean, now: Date): Promise<ChapterSummary> {
  const row = await db.prepare(`${SUMMARY_SQL} WHERE c.id = ?`).bind(id).first<ChapterRow>();
  if (!row) throw new AppError(404, 'chapter not found');
  if (!Number.isInteger(value) || (value as number) < 0 || (value as number) >= row.pages) throw new AppError(400, `page must be 0–${row.pages - 1}`);
  const page = value as number;
  // In one statement, so a page saved at the same time can't undo "done".
  const kept = await db
    .prepare('UPDATE reading_chapters SET at_page = ?, finished_at = CASE WHEN ? THEN IFNULL(finished_at, ?) ELSE finished_at END WHERE id = ? RETURNING finished_at')
    .bind(page, done ? 1 : 0, iso(now), id)
    .first<{ finished_at: string | null }>();
  return toSummary({ ...row, at_page: page, finished_at: kept?.finished_at ?? null });
}

/** Deletes a chapter with its pages and bubbles. */
export async function deleteChapter(db: D1Database, id: number): Promise<void> {
  const found = await db.prepare('SELECT 1 FROM reading_chapters WHERE id = ?').bind(id).first();
  if (!found) throw new AppError(404, 'chapter not found');
  await db.batch([
    db.prepare('DELETE FROM reading_bubbles WHERE chapter_id = ?').bind(id),
    db.prepare('DELETE FROM reading_pages WHERE chapter_id = ?').bind(id),
    db.prepare('DELETE FROM reading_chapters WHERE id = ?').bind(id),
  ]);
}
