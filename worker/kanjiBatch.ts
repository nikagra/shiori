import { batches, usedReadings, type BatchData } from '../shared/kanjiCourse';
import { N4_KANJI, N5_KANJI } from '../shared/furigana';
import { neighbourFinder } from '../shared/confusables';
import { lessonWordsWith, lookalikeFinder, toTestWord } from '../shared/kanjiTest';
import { AppError } from './db';
import { kanjiHook } from './kanjiPages';
import { introducedKanji, kanjiSpellings, kanjiTestWords } from './kanjiPractice';
import { getLesson, listCourses } from './kanjiCourses';
import { kanjiEntries, wrongOkurigana } from './dict';

// One batch of a lesson to learn (phase 2 of the kanji learning path,
// Mikita, 8 Dec): its kanji with their entries, hooks and the readings the
// lesson's words use, and those words for the check.

export async function batchData(study: D1Database, dict: D1Database, lessonId: number, number: number): Promise<BatchData> {
  const lesson = await getLesson(study, lessonId);
  const cut = batches([...lesson.kanji]);
  const batch = cut[number - 1];
  if (!batch) throw new AppError(404, 'the lesson has no such batch');
  const course = (await listCourses(study)).find((c) => c.id === lesson.courseId)!;
  // Look-alikes are picked among the course's kanji and the N5 and N4 kanji: ones you have met.
  const pool = [...new Set([...course.lessons.flatMap((l) => [...l.kanji]), ...N5_KANJI, ...N4_KANJI])];
  const [entries, hooks, introduced, listWords, spellings] = await Promise.all([
    kanjiEntries(dict, pool),
    Promise.all(batch.map((k) => kanjiHook(study, k))),
    introducedKanji(study, batch),
    kanjiTestWords(study, lesson.listId, lesson.courseId),
    kanjiSpellings(study),
  ]);
  const byLiteral = new Map(entries.map((e) => [e.literal, e]));
  const lookalikes = lookalikeFinder(entries);
  const neighbours = neighbourFinder(spellings);
  // The lesson's linked words, and the list's words linked to no lesson of the course; each written with a kanji of the batch.
  const words = lessonWordsWith(listWords.map(toTestWord), lessonId, batch);
  const misspellings = await wrongOkurigana(dict, words);
  return {
    lesson: { id: lessonId, courseId: lesson.courseId, courseName: lesson.courseName, label: lesson.label, title: lesson.title, listId: lesson.listId },
    number,
    batches: cut.length,
    kanji: batch.map((literal, i) => {
      const entry = byLiteral.get(literal) ?? null;
      return {
        literal,
        lesson: lessonId,
        meanings: entry?.meanings.slice(0, 4) ?? [],
        readings: entry ? [...entry.on, ...entry.kun] : [],
        ...lookalikes(entry),
        entry,
        hook: hooks[i],
        introduced: introduced.has(literal),
        used: entry ? usedReadings(entry, words) : [],
      };
    }),
    words: words.map((w, i) => ({ ...w, neighbours: neighbours(w), misspellings: misspellings[i] })),
  };
}
