import { kanjiCharacters } from './furigana';

// Kanji courses (Mikita, 8 Dec 2026): a course is a class's or a book's kanji
// (Sakura N4, N3 Somatome), in lessons. A lesson holds its kanji in order and
// the words linked to it; the words stay in their own lists. Lessons are made
// in the app: kanji are attached from the dictionary, and words are linked one
// by one (a word's Kanji lesson) or a whole list at once, from a proposal you
// check (lessonFor).

/** Longest course name, lesson label, title or group. */
export const MAX_COURSE_TEXT = 60;
/** A lesson holds at most this many kanji. */
export const MAX_LESSON_KANJI = 40;
/** At most this many words are linked in one go. */
export const MAX_LINKS = 1000;

/** A lesson as lists of lessons show it. */
export interface LessonRef {
  id: number;
  courseId: number;
  courseName: string;
  label: string;
  title: string;
}

export interface LessonSummary {
  id: number;
  label: string;
  title: string;
  group: string | null;
  /** Its kanji in order, as one string. */
  kanji: string;
  words: number;
}

export interface CourseSummary {
  id: number;
  name: string;
  listId: number | null;
  listName: string | null;
  lessons: LessonSummary[];
}

/** "L17", or the label as the book writes it when it isn't a plain number ("1-1"). */
export const lessonName = (label: string) => (/^\d+$/.test(label) ? `L${label}` : label);

/** "L17 交通 Traffic": a lesson's name within its course. */
export const lessonHeading = (l: Pick<LessonRef, 'label' | 'title'>) => [lessonName(l.label), l.title].filter(Boolean).join(' ');

/** "Sakura N4 L17 交通 Traffic". */
export const lessonTitle = (l: Pick<LessonRef, 'courseName' | 'label' | 'title'>) => `${l.courseName} ${lessonHeading(l)}`;

/**
 * A lesson's kanji in batches of three, the last one taking two to four so no
 * kanji is left alone (10: 3, 3, 4; 8: 3, 3, 2; 7: 3, 4); a lesson of four or
 * fewer is one batch. Worked out each
 * time, so changing a lesson's kanji just cuts them again.
 */
export function batches<T>(kanji: readonly T[]): T[][] {
  const n = kanji.length;
  if (n <= 4) return n ? [[...kanji]] : [];
  const sizes = Array<number>(Math.floor(n / 3)).fill(3);
  if (n % 3 === 1) sizes[sizes.length - 1] = 4;
  if (n % 3 === 2) sizes.push(2);
  let at = 0;
  return sizes.map((size) => kanji.slice(at, (at += size)));
}

/** Where each kanji of a course is: its lesson. */
export type CourseKanji = ReadonlyMap<string, { lessonId: number; position: number }>;

/**
 * The lesson a word belongs to, going by its kanji: of the course's lessons
 * whose kanji it's written with, the latest (a word is learned once all its
 * kanji have been taught: 図形 is L16 for 図, not L13 for 形). Null for a word
 * using none of the course's kanji.
 */
export function lessonFor(written: string | null, course: CourseKanji): number | null {
  let best: { lessonId: number; position: number } | null = null;
  for (const c of kanjiCharacters(written ?? '')) {
    const at = course.get(c);
    if (at && (!best || at.position > best.position)) best = at;
  }
  return best?.lessonId ?? null;
}

/** The lessons whose kanji a word is written with (each once, in the order given). */
export function lessonsUsing<L extends { id: number; kanji: string }>(written: string | null, lessons: readonly L[]): L[] {
  const chars = new Set(kanjiCharacters(written ?? ''));
  return lessons.filter((l) => [...l.kanji].some((c) => chars.has(c)));
}

/** The kanji in some text, each once, in order: what a lesson is given to attach. */
export const kanjiToAttach = (text: string) => [...new Set(kanjiCharacters(text))];
