// Reading manga and books with Shiori beside the page (Mikita, 29 Dec 2026):
// you read your own paper copy, and Shiori is the chapter's companion, page
// by page and bubble by bubble: the text with furigana over kanji you don't
// know yet, its words to add to a list, its grammar with its JLPT level, and
// a translation you open once you've tried.
//
// A chapter comes in as a file prepared ahead from photos of its pages (as a
// listening test does from a video), checked by a second reader. The
// repository is public, so no book text is kept in it, and Shiori keeps no
// pictures of pages.

import { checkWords, type FileWord, type FileWordShown } from './fileWords.ts';
import { grammarPoint, pointForPattern, type GrammarPoint } from './grammar.ts';

/** Manga or a book: the list a chapter's words go to unless you choose another. */
export const READING_KINDS = { manga: 'Manga', book: 'Books' } as const;
export type ReadingKind = keyof typeof READING_KINDS;

/**
 * Grammar levels as the common JLPT lists give them (there's no official
 * list since 2010, so a point can sit a level apart between lists).
 */
export const GRAMMAR_LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const;
export type GrammarLevel = (typeof GRAMMAR_LEVELS)[number];

/** The levels you're learning now (Mikita: N5 passed, N4 next); grammar above them shows as "For later". */
export const NOW_LEVELS: readonly GrammarLevel[] = ['N5', 'N4'];
export const forLater = (level: GrammarLevel | null) => level !== null && !NOW_LEVELS.includes(level);

/** A note's point on the grammar map: the one it names, or the one its pattern is. */
export const notePoint = (g: GrammarNote): GrammarPoint | null => (g.point ? grammarPoint(g.point) : null) ?? pointForPattern(g.pattern);

export interface GrammarNote {
  /** The pattern as a learner looks it up: ～ことにした, AというよりB. */
  pattern: string;
  /** null for a point the JLPT lists don't have as such (a clipped sentence, a set phrase). */
  level: GrammarLevel | null;
  /** What it does here, in English. */
  note: string;
  /**
   * Its point on the grammar map (shared/grammar.ts), for a pattern the map
   * doesn't find by itself (言われた: v-pass). Without it, the note's pattern
   * is looked up (～から: kara).
   */
  point?: string;
}

/** A speech bubble or caption, in reading order. */
export interface BubbleInput {
  /** The text, with readings in brackets after the kanji they read (鬼[おに]に立[た]ち向[む]かう), as the book prints them. */
  text: string;
  /** In English, shown once you open it. */
  translation: string;
  words: FileWord[];
  grammar: GrammarNote[];
}

export interface ReadingPageInput {
  /** The page's number in the book, when it has one. */
  label: string | null;
  bubbles: BubbleInput[];
}

export interface ChapterInput {
  kind: ReadingKind;
  /** The manga or book: Kimetsu no Yaiba. */
  work: string;
  volume: number | null;
  chapter: number;
  title: string;
  pages: ReadingPageInput[];
}

/** A chapter as the Reading tab lists it. */
export interface ChapterSummary {
  id: number;
  kind: ReadingKind;
  work: string;
  volume: number | null;
  chapter: number;
  title: string;
  pages: number;
  /** The page you're on (from 0): where the chapter opens. */
  at: number;
  /** When you reached its end, or null. */
  finishedAt: string | null;
}

export interface BubbleShown extends Omit<BubbleInput, 'words'> {
  words: FileWordShown[];
}

/** A chapter to read: its pages with their bubbles, each word with the one you have for it. */
export interface Chapter extends ChapterSummary {
  pageList: { label: string | null; bubbles: BubbleShown[] }[];
}

export const MAX_PAGES = 80;
export const MAX_BUBBLES = 40;
const MAX_NAME = 120;
const MAX_TEXT = 400;
const MAX_TRANSLATION = 600;
const MAX_PATTERN = 40;
const MAX_GRAMMAR_NOTE = 300;
const MAX_GRAMMAR = 8;
const MAX_LABEL = 10;

/** "Kimetsu no Yaiba 1 · Chapter 3: Title" for headings; without the work, "Volume 1 · Chapter 3: Title" (under the work's name). */
export function chapterName(c: Pick<ChapterSummary, 'work' | 'volume' | 'chapter' | 'title'>, withWork = true): string {
  const volume = c.volume === null ? '' : withWork ? ` ${c.volume}` : `Volume ${c.volume}`;
  const where = [withWork ? `${c.work}${volume}` : volume, `Chapter ${c.chapter}`].filter(Boolean).join(' · ');
  return c.title ? `${where}: ${c.title}` : where;
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');
const isWhole = (v: unknown, min: number) => Number.isInteger(v) && (v as number) >= min;

/**
 * Reads one chapter, checking every field. Returns the problems found as
 * sentences, so a hand-made file can be fixed.
 */
export function checkChapter(raw: unknown, at = 'chapter'): { chapter: ChapterInput | null; problems: string[] } {
  const problems: string[] = [];
  if (!raw || typeof raw !== 'object') return { chapter: null, problems: [`${at}: not an object`] };
  const c = raw as Record<string, unknown>;
  const kind = c.kind as ReadingKind;
  if (typeof kind !== 'string' || !Object.hasOwn(READING_KINDS, kind)) problems.push(`${at}: kind must be ${Object.keys(READING_KINDS).join(' or ')}`);
  const work = text(c.work);
  if (!work || work.length > MAX_NAME) problems.push(`${at}: work must be 1–${MAX_NAME} characters`);
  const volume = c.volume ?? null;
  if (volume !== null && !isWhole(volume, 1)) problems.push(`${at}: volume must be 1 or more, or null`);
  if (!isWhole(c.chapter, 0)) problems.push(`${at}: chapter must be a whole number`);
  if (c.title !== undefined && c.title !== null && typeof c.title !== 'string') problems.push(`${at}: title must be text`);
  const title = text(c.title);
  if (title.length > MAX_NAME) problems.push(`${at}: title can be at most ${MAX_NAME} characters`);
  const list = Array.isArray(c.pages) ? c.pages : null;
  if (!list || list.length === 0 || list.length > MAX_PAGES) problems.push(`${at}: pages must list 1–${MAX_PAGES} pages`);
  const pages: ReadingPageInput[] = (list ?? []).map((raw, i) => checkPage(raw, `${at}, page ${i + 1}`, problems));
  if (problems.length) return { chapter: null, problems };
  return { chapter: { kind, work, volume: volume as number | null, chapter: c.chapter as number, title, pages }, problems };
}

function checkPage(raw: unknown, where: string, problems: string[]): ReadingPageInput {
  const p = (raw ?? {}) as Record<string, unknown>;
  const label = p.label === undefined || p.label === null ? null : typeof p.label === 'number' ? String(p.label) : text(p.label);
  if (label !== null && (!label || label.length > MAX_LABEL || label.startsWith('-'))) problems.push(`${where}: label must be the book's page number, at most ${MAX_LABEL} characters, or null`);
  const list = Array.isArray(p.bubbles) ? p.bubbles : null;
  // A page of pictures alone has no bubbles.
  if (!list || list.length > MAX_BUBBLES) problems.push(`${where}: bubbles must be a list of at most ${MAX_BUBBLES}`);
  const bubbles = (list ?? []).map((raw, i) => checkBubble(raw, `${where}, bubble ${i + 1}`, problems));
  return { label, bubbles };
}

function checkBubble(raw: unknown, where: string, problems: string[]): BubbleInput {
  const b = (raw ?? {}) as Record<string, unknown>;
  const t = text(b.text);
  if (!t || t.length > MAX_TEXT) problems.push(`${where}: text must be 1–${MAX_TEXT} characters`);
  const translation = text(b.translation);
  if (!translation || translation.length > MAX_TRANSLATION) problems.push(`${where}: translation must be 1–${MAX_TRANSLATION} characters`);
  const words = checkWords(b.words, where, problems, { meanings: true });
  const grammar: GrammarNote[] = [];
  if (b.grammar !== undefined && b.grammar !== null) {
    if (!Array.isArray(b.grammar) || b.grammar.length > MAX_GRAMMAR) problems.push(`${where}: grammar must be a list of at most ${MAX_GRAMMAR}`);
    else
      b.grammar.forEach((g: Record<string, unknown> | null, i) => {
        const at = `${where}: grammar ${i + 1}`;
        const pattern = text(g?.pattern);
        const note = text(g?.note);
        const level = (g?.level ?? null) as GrammarLevel | null;
        if (!pattern || pattern.length > MAX_PATTERN) problems.push(`${at} pattern must be 1–${MAX_PATTERN} characters`);
        else if (level !== null && !GRAMMAR_LEVELS.includes(level)) problems.push(`${at} level must be one of ${GRAMMAR_LEVELS.join(', ')}, or null`);
        else if (!note || note.length > MAX_GRAMMAR_NOTE) problems.push(`${at} note must be 1–${MAX_GRAMMAR_NOTE} characters`);
        else if (g?.point !== undefined && g.point !== null && (typeof g.point !== 'string' || !grammarPoint(g.point))) problems.push(`${at} point must be a point on the grammar map, such as te-kara`);
        else grammar.push(typeof g?.point === 'string' ? { pattern, level, note, point: g.point } : { pattern, level, note });
      });
  }
  return { text: t, translation, words, grammar };
}

/** A file of chapters: one chapter, a list of them, or { chapters: [...] }. */
export function parseReadingFile(content: string): { chapters: ChapterInput[]; problems: string[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    return { chapters: [], problems: ['the file is not JSON'] };
  }
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { chapters?: unknown }).chapters)
      ? (raw as { chapters: unknown[] }).chapters
      : [raw];
  if (list.length === 0) return { chapters: [], problems: ['the file has no chapters'] };
  const chapters: ChapterInput[] = [];
  const problems: string[] = [];
  list.forEach((c, i) => {
    const r = checkChapter(c, list.length > 1 ? `chapter ${i + 1}` : 'chapter');
    if (r.chapter) chapters.push(r.chapter);
    problems.push(...r.problems);
  });
  return { chapters: problems.length ? [] : chapters, problems };
}

/** The same chapter of the same work and volume: a file for it again updates it. */
export const chapterKey = (c: Pick<ChapterInput, 'work' | 'volume' | 'chapter'>) => `${c.work}|${c.volume ?? ''}|${c.chapter}`;
