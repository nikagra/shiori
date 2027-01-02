import { toHiragana } from 'wanakana';
import { kanjiCharacters } from './furigana';
import { kunReading, type KanjiEntry } from './kanjiEntry';
import { spreadQuestions, testQuestions, type Question, type QuestionKind, type TestKanji, type TestWord } from './kanjiTest';
import type { Random } from './pageSession';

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
  /** The first of its batches (1-based) with a kanji not introduced yet, or null when all are. */
  nextBatch: number | null;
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

/** "L2", "L1–L20", "L1, L3, L5–L7": a test's lessons, consecutive ones as a range (course order). */
export function lessonsLabel(picked: readonly number[], course: readonly { lesson: number; label: string }[]): string {
  const set = new Set(picked);
  const runs: (typeof course)[number][][] = [];
  let run: (typeof course)[number][] = [];
  for (const l of course) {
    if (set.has(l.lesson)) run.push(l);
    else if (run.length) runs.push(run), (run = []);
  }
  if (run.length) runs.push(run);
  return runs.map((r) => (r.length === 1 ? lessonName(r[0].label) : `${lessonName(r[0].label)}–${lessonName(r[r.length - 1].label)}`)).join(', ');
}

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

/** The first batch (1-based) with a kanji not introduced yet, or null when every kanji is. */
export function nextBatch(kanji: readonly { introduced: boolean }[]): number | null {
  const at = batches(kanji).findIndex((b) => b.some((k) => !k.introduced));
  return at < 0 ? null : at + 1;
}

/**
 * What to learn next in a course (the Kanji screen, Study and Today, Mikita 17 Dec):
 * the next batch of the first lesson, in course order, that has one.
 */
export function nextInCourse(course: Pick<CourseSummary, 'lessons'>): { lesson: LessonSummary; batch: number; kanji: string[] } | null {
  for (const lesson of course.lessons) {
    if (lesson.nextBatch === null) continue;
    const kanji = batches([...lesson.kanji])[lesson.nextBatch - 1] ?? [];
    return { lesson, batch: lesson.nextBatch, kanji };
  }
  return null;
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
 * else when the reading shows in the word's kana. Kanji review asks these
 * readings, so a word must not bring in readings it doesn't use: 明 in
 * 夜明け (furigana あ, then け) is あ.ける, not the other nine あ… readings.
 */
export function usedReadings(k: Pick<KanjiEntry, 'literal' | 'on' | 'kun'>, words: readonly Pick<TestWord, 'kanji' | 'kana' | 'furigana'>[]): string[] {
  const stem = (r: string) => toHiragana(r.replace(/-/g, '').split('.')[0]);
  const okurigana = (r: string) => toHiragana(r.replace(/-/g, '').split('.')[1] ?? '');
  const whole = (r: string) => toHiragana(kunReading(r));
  const affix = (r: string) => r.includes('-');
  const all = [...k.on, ...k.kun];
  const used = new Set<string>();
  for (const w of words) {
    if (!w.kanji.includes(k.literal)) continue;
    const at = w.furigana?.findIndex(([text]) => text === k.literal) ?? -1;
    const ruby = at >= 0 ? w.furigana![at][1] : undefined;
    if (ruby !== undefined) {
      const read = toHiragana(ruby);
      const exact = all.filter((r) => stem(r) === read || unvoiced(stem(r)) === unvoiced(read));
      // Only without an exact match, a sound change: a small っ at the end (学校: がっ for がく), or a voiced start (手紙: がみ for かみ, 一本: ぽん for ほん).
      const changed = all.filter((r) => {
        const s = unvoiced(stem(r));
        const v = unvoiced(read);
        return s.length > 1 && v.length > 1 && v.endsWith('っ') && s.slice(0, -1) === v.slice(0, -1);
      });
      // Several readings share the stem (あ.ける, あ.かり, あ.く…): the kana after the kanji tells which.
      const after = toHiragana(w.furigana![at + 1]?.[1] === undefined ? (w.furigana![at + 1]?.[0] ?? '') : '');
      for (const r of narrow(exact.length ? exact : changed, after, okurigana, affix)) used.add(r);
    } else {
      // Without furigana, readings whose whole word shows in the kana (明るい: あか.るい); failing that, a
      // stem and a kana of its okurigana's row (好き: す.く, 休み: やす.む, the shortest okurigana). Affixes (-か, -う) only match
      // too much (日課, 誕生日). One found inside another (よ in よる) is that one.
      const kana = toHiragana(w.kana);
      const words = all.filter((r) => !affix(r));
      const bent = (r: string) => okurigana(r) !== '' && [...kana].some((c, i) => sameRow(c, okurigana(r)[0]) && kana.slice(0, i).endsWith(stem(r)));
      const wholeFound = words.filter((r) => kana.includes(whole(r)));
      // Of bent ones, the shortest okurigana: 休み is やす.む, not やす.まる.
      const bentFound = words.filter(bent);
      const shortest = Math.min(...bentFound.map((r) => okurigana(r).length));
      const found = wholeFound.length ? wholeFound : bentFound.filter((r) => okurigana(r).length === shortest);
      for (const r of found) if (!found.some((o) => o !== r && whole(o).length > whole(r).length && whole(o).includes(whole(r)))) used.add(r);
    }
  }
  return all.filter((r) => used.has(r));
}

/**
 * Of readings with the same stem, the ones the kana after the kanji fits:
 * okurigana starting with that kana (け: あ.ける), else with one of its row
 * (き for す.く in 好き); a whole reading over an affix (あ.ける over -あ.け).
 */
function narrow(readings: string[], after: string, okurigana: (r: string) => string, affix: (r: string) => boolean): string[] {
  if (readings.length < 2) return readings;
  const next = after[0] ?? '';
  const same = readings.filter((r) => okurigana(r) !== '' && okurigana(r)[0] === next);
  const row = readings.filter((r) => okurigana(r) !== '' && sameRow(okurigana(r)[0], next));
  const bare = readings.filter((r) => okurigana(r) === '');
  const fits = same.length ? same : row.length ? row : bare.length ? bare : readings;
  const whole = fits.filter((r) => !affix(r));
  return whole.length ? whole : fits;
}

const KANA_ROWS = ['あいうえお', 'かきくけこ', 'がぎぐげご', 'さしすせそ', 'ざじずぜぞ', 'たちつてと', 'だぢづでど', 'なにぬねの', 'はひふへほ', 'ばびぶべぼ', 'ぱぴぷぺぽ', 'まみむめも', 'やゆよ', 'らりるれろ', 'わを'];

/** Whether two kana are in the same row (く and き: a verb's okurigana as the word bends it). */
const sameRow = (a: string, b: string) => a !== '' && b !== '' && KANA_ROWS.some((row) => row.includes(a) && row.includes(b));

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
 * of each kanji no word asks about. Spread out (spreadQuestions).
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
  return spreadQuestions([...questions, ...meanings], random);
}
