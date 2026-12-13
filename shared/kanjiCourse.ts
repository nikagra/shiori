import { toHiragana } from 'wanakana';
import { kanjiCharacters } from './furigana';
import { kunReading, type KanjiEntry } from './kanjiEntry';
import { testQuestions, type Question, type QuestionKind, type TestKanji, type TestWord } from './kanjiTest';
import { shuffle, type Random } from './pageSession';

// Kanji courses (Mikita, 8 Dec 2026): a course is a class's or a book's kanji
// (Sakura N4, N3 Somatome), in lessons. A lesson holds its kanji in order and
// the words linked to it; the words stay in their own lists. Lessons are made
// in the app: kanji are attached from the dictionary, and words are linked one
// by one (the Kanji lessons in a word's editor; a word can be in several) or a whole list at once, from a proposal you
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
  /** How many of its kanji are introduced (phase 2). */
  introduced: number;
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

// ---------------------------------------------------------------- batches (phase 2)

/** A batch's kanji, as its introduction and check show it. */
export interface BatchKanji extends TestKanji {
  /** The dictionary's entry, or null (the kanji aren't loaded, or the dictionary doesn't have it). */
  entry: KanjiEntry | null;
  hook: string | null;
  introduced: boolean;
  /** The readings (as KANJIDIC writes them) the lesson's words use. */
  used: string[];
}

/** GET /api/kanji-lessons/:id/batches/:n: one batch to learn. */
export interface BatchData {
  lesson: LessonRef & { listId: number | null };
  /** 1-based. */
  number: number;
  /** How many batches the lesson has. */
  batches: number;
  kanji: BatchKanji[];
  /** The lesson's words written with the batch's kanji: its linked words, and the course list's words in no lesson of the course. */
  words: TestWord[];
}

/**
 * The readings of a kanji (KANJIDIC's: コウ, かま.える) that these words
 * use: by the word's per-kanji furigana when it has them (屋 in 本屋 is や),
 * else when the reading shows in the word's kana.
 */
export function usedReadings(k: Pick<KanjiEntry, 'literal' | 'on' | 'kun'>, words: readonly Pick<TestWord, 'kanji' | 'kana' | 'furigana'>[]): string[] {
  const stem = (r: string) => toHiragana(r.replace(/-/g, '').split('.')[0]);
  const all = [...k.on, ...k.kun];
  const used = new Set<string>();
  for (const w of words) {
    if (!w.kanji.includes(k.literal)) continue;
    const ruby = w.furigana?.find(([text]) => text === k.literal)?.[1];
    if (ruby !== undefined) {
      const read = toHiragana(ruby);
      const exact = all.filter((r) => stem(r) === read || unvoiced(stem(r)) === unvoiced(read));
      // Only without an exact match, a sound change: a small っ at the end (学校: がっ for がく), or a voiced start (手紙: がみ for かみ, 一本: ぽん for ほん).
      const changed = all.filter((r) => {
        const s = unvoiced(stem(r));
        const v = unvoiced(read);
        return s.length > 1 && v.length > 1 && v.endsWith('っ') && s.slice(0, -1) === v.slice(0, -1);
      });
      for (const r of exact.length ? exact : changed) used.add(r);
    } else {
      // Without furigana, a reading whose whole word shows in the kana (明るい: あか.るい, not あ.ける); one
      // inside another found (よ in よる) is that one.
      const kana = toHiragana(w.kana);
      const whole = (r: string) => toHiragana(kunReading(r));
      const found = all.filter((r) => kana.includes(whole(r)));
      for (const r of found) if (!found.some((o) => o !== r && whole(o).length > whole(r).length && whole(o).includes(whole(r)))) used.add(r);
    }
  }
  return all.filter((r) => used.has(r));
}

/** A reading with the dakuten or handakuten of its first kana taken off (がみ → かみ, ぽん → ほん). */
function unvoiced(reading: string): string {
  if (!reading) return reading;
  return reading[0].normalize('NFD').replace(/[\u3099\u309A]/g, '').normalize('NFC') + reading.slice(1);
}

/** The check asks about at most this many words per kanji. */
export const CHECK_WORDS_PER_KANJI = 2;

/**
 * The check after a batch's introduction: for each kanji up to two of its
 * words, each asked to read, to write and among look-alikes; and the meaning
 * of each kanji no word asks about. Shuffled.
 */
export function checkQuestions(words: readonly TestWord[], kanji: readonly TestKanji[], random: Random): Question[] {
  const picked: TestWord[] = [];
  for (const k of kanji) {
    // A word picked for an earlier kanji counts for this one too.
    const have = picked.filter((w) => w.kanji.includes(k.literal)).length;
    const more = words.filter((w) => w.kanji.includes(k.literal) && !picked.includes(w)).slice(0, Math.max(0, CHECK_WORDS_PER_KANJI - have));
    picked.push(...more);
  }
  const questions = testQuestions(picked, kanji, new Set<QuestionKind>(['reading', 'writing', 'lookalike']), random);
  const covered = new Set(picked.flatMap((w) => [...w.kanji]));
  const meanings = testQuestions([], kanji.filter((k) => !covered.has(k.literal)), new Set<QuestionKind>(['meaning']), random);
  return shuffle([...questions, ...meanings], random);
}
