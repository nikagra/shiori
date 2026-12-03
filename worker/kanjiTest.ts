import { N4_KANJI, N5_KANJI } from '../shared/furigana';
import { KANJI_LESSONS, TEST_KANJI } from '../shared/kanjiLessons';
import { similarKanji, type KanjiTestData } from '../shared/kanjiTest';
import * as db from './db';
import { kanjiEntries } from './dict';

// What the kanji test screen needs in one go: the lessons with their kanji
// (meanings, readings, look-alikes, now or later), your words that ask about
// them, and how each question went so far.

/** Look-alikes are picked among the test kanji and the N5 and N4 kanji: ones you have met. */
const LOOKALIKE_POOL = [...new Set([...TEST_KANJI, ...N5_KANJI, ...N4_KANJI])];

export async function kanjiTestData(study: D1Database, dict: D1Database): Promise<KanjiTestData> {
  const settings = await db.kanjiTestSettings(study);
  const [pool, later, words, stats] = await Promise.all([
    kanjiEntries(dict, LOOKALIKE_POOL),
    db.laterKanji(study),
    db.kanjiTestWords(study, settings.listId),
    db.kanjiPracticeStats(study),
  ]);
  const entries = new Map(pool.map((k) => [k.literal, k]));
  const laterSet = new Set(later);
  const lessons = KANJI_LESSONS.map((l) => ({
    lesson: l.lesson,
    theme: l.theme,
    kanji: [...l.kanji].map((literal) => {
      const entry = entries.get(literal);
      return {
        literal,
        lesson: l.lesson,
        meanings: entry?.meanings.slice(0, 4) ?? [],
        readings: entry ? [...entry.on, ...entry.kun] : [],
        similar: entry ? similarKanji(entry, pool) : [],
        later: laterSet.has(literal),
      };
    }),
  }));
  return {
    settings,
    lessons,
    words: words.map((w) => ({ id: w.id, kanji: w.kanji!, kana: w.kana, coreMeaning: w.coreMeaning, furigana: w.furigana })),
    stats,
  };
}
