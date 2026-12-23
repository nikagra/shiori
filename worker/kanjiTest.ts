import { N4_KANJI, N5_KANJI } from '../shared/furigana';
import { neighbourFinder } from '../shared/confusables';
import { lookalikeFinder, toTestWord, type KanjiTestData } from '../shared/kanjiTest';
import { introducedKanji, kanjiPracticeStats, kanjiSpellings, kanjiTestSettings, kanjiTestWords, laterKanji } from './kanjiPractice';
import { listCourses } from './kanjiCourses';
import { listTests } from './kanjiTests';
import { kanjiEntries, wrongOkurigana } from './dict';

// What the kanji test screen needs in one go: the course's lessons with their
// kanji (meanings, readings, look-alikes, now or later), your words that ask
// about them, and how each question went so far.

export async function kanjiTestData(study: D1Database, dict: D1Database): Promise<KanjiTestData> {
  const [settings, courses] = await Promise.all([kanjiTestSettings(study), listCourses(study)]);
  const course = courses.find((c) => c.id === settings.courseId);
  const courseKanji = (course?.lessons ?? []).flatMap((l) => [...l.kanji]);
  // Look-alikes are picked among the course's kanji and the N5 and N4 kanji: ones you have met.
  const lookalikePool = [...new Set([...courseKanji, ...N5_KANJI, ...N4_KANJI])];
  const [pool, later, introduced, words, stats, tests, spellings] = await Promise.all([
    kanjiEntries(dict, lookalikePool),
    laterKanji(study),
    introducedKanji(study, courseKanji),
    kanjiTestWords(study, settings.listId, settings.courseId),
    kanjiPracticeStats(study),
    course ? listTests(study, course.id) : Promise.resolve([]),
    kanjiSpellings(study),
  ]);
  const entries = new Map(pool.map((k) => [k.literal, k]));
  const laterSet = new Set(later);
  const lookalikes = lookalikeFinder(pool);
  const neighbours = neighbourFinder(spellings);
  const asked = words.map(toTestWord);
  const misspellings = await wrongOkurigana(dict, asked);
  const lessons = (course?.lessons ?? []).map((l) => ({
    lesson: l.id,
    label: l.label,
    theme: l.title,
    kanji: [...l.kanji].map((literal) => {
      const entry = entries.get(literal);
      return {
        literal,
        lesson: l.id,
        meanings: entry?.meanings.slice(0, 4) ?? [],
        readings: entry ? [...entry.on, ...entry.kun] : [],
        ...lookalikes(entry),
        later: laterSet.has(literal),
        introduced: introduced.has(literal),
      };
    }),
  }));
  return {
    settings,
    courses: courses.map((c) => ({ id: c.id, name: c.name })),
    lessons,
    words: asked.map((w, i) => ({ ...w, neighbours: neighbours(w), misspellings: misspellings[i] })),
    stats,
    tests,
  };
}
