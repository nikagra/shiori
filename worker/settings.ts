import { DEFAULT_PREFS, HINTS_TO_LEARNING, isKanji, knownKanjiSet, markLearning, uniqueKanji, type FuriganaPrefs } from '../shared/furigana';
import { DEFAULT_STUDY, NEW_WORDS_RANGE, type StudyPrefs } from '../shared/study';
import { AppError, iso } from './db';

// Furigana and study settings.

export interface FuriganaState {
  prefs: FuriganaPrefs;
  /** False until prefs were saved once, so a device can offer its old local ones. */
  stored: boolean;
}

const LEVELS = ['none', 'n5', 'n4'];

export async function getFurigana(db: D1Database): Promise<FuriganaState> {
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'furigana'").first<{ value: string }>();
  return row ? { prefs: { ...DEFAULT_PREFS, ...(JSON.parse(row.value) as Partial<FuriganaPrefs>) }, stored: true } : { prefs: DEFAULT_PREFS, stored: false };
}

function cleanPrefs(input: Partial<FuriganaPrefs>): FuriganaPrefs {
  if (!LEVELS.includes(input.kanjiLevel ?? '')) throw new AppError(400, 'kanjiLevel must be none, n5 or n4');
  return {
    kanjiLevel: input.kanjiLevel!,
    knownKanji: uniqueKanji(String(input.knownKanji ?? '')),
    learningKanji: uniqueKanji(String(input.learningKanji ?? '')),
  };
}

/**
 * Saves your furigana prefs. Kanji that become known here start with a clean
 * slate: their earlier peeks no longer count towards moving them back.
 */
export async function setFurigana(db: D1Database, input: Partial<FuriganaPrefs>, now: Date): Promise<FuriganaState> {
  const prefs = cleanPrefs(input);
  const before = knownKanjiSet((await getFurigana(db)).prefs);
  const nowKnown = [...knownKanjiSet(prefs)].filter((k) => !before.has(k));
  const stmts = [
    db
      .prepare("INSERT INTO settings (key, value, updated_at) VALUES ('furigana', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
      .bind(JSON.stringify(prefs), iso(now)),
    ...nowKnown.map((k) => db.prepare('UPDATE kanji_hints SET cleared = 1 WHERE kanji = ? AND cleared = 0').bind(k)),
  ];
  await db.batch(stmts);
  return { prefs, stored: true };
}

/**
 * Records a furigana peek on a word. Each known kanji it revealed gets a mark
 * against it; at HINTS_TO_LEARNING marks it moves to "still learning".
 */
export async function recordFuriganaHint(
  db: D1Database,
  wordId: number,
  kanji: string,
  now: Date,
): Promise<FuriganaState & { movedToLearning: string }> {
  const revealed = uniqueKanji(kanji);
  if (!revealed || [...kanji].some((ch) => !isKanji(ch))) throw new AppError(400, 'kanji must list the kanji the hint revealed');
  if (!(await db.prepare('SELECT id FROM words WHERE id = ?').bind(wordId).first())) throw new AppError(404, 'word not found');
  await db.batch(
    [...revealed].map((k) => db.prepare('INSERT INTO kanji_hints (kanji, word_id, created_at) VALUES (?, ?, ?)').bind(k, wordId, iso(now))),
  );
  const state = await getFurigana(db);
  const known = knownKanjiSet(state.prefs);
  const placeholders = [...revealed].map(() => '?').join(', ');
  const counts = await db
    .prepare(`SELECT kanji, COUNT(*) AS n FROM kanji_hints WHERE cleared = 0 AND kanji IN (${placeholders}) GROUP BY kanji`)
    .bind(...revealed)
    .all<{ kanji: string; n: number }>();
  const moved = counts.results.filter((r) => r.n >= HINTS_TO_LEARNING && known.has(r.kanji)).map((r) => r.kanji).join('');
  if (!moved) return { ...state, movedToLearning: '' };
  const prefs = markLearning(state.prefs, moved);
  await db
    .prepare("INSERT INTO settings (key, value, updated_at) VALUES ('furigana', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .bind(JSON.stringify(prefs), iso(now))
    .run();
  return { prefs, stored: true, movedToLearning: moved };
}

export async function getStudy(db: D1Database): Promise<StudyPrefs> {
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'study'").first<{ value: string }>();
  return row ? { ...DEFAULT_STUDY, ...(JSON.parse(row.value) as Partial<StudyPrefs>) } : DEFAULT_STUDY;
}

/** Changes the study settings you send; the others stay as they were. */
export async function setStudy(db: D1Database, input: Partial<StudyPrefs> | null, now: Date): Promise<StudyPrefs> {
  if (input === null || typeof input !== 'object' || (input.newWordsPerDay === undefined && input.showIntervals === undefined)) {
    throw new AppError(400, 'send newWordsPerDay or showIntervals');
  }
  const prefs = { ...(await getStudy(db)) };
  if (input.newWordsPerDay !== undefined) {
    const n = input.newWordsPerDay;
    const [min, max] = NEW_WORDS_RANGE;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) throw new AppError(400, `newWordsPerDay must be a whole number ${min}–${max}`);
    prefs.newWordsPerDay = n;
  }
  if (input.showIntervals !== undefined) {
    if (typeof input.showIntervals !== 'boolean') throw new AppError(400, 'showIntervals must be true or false');
    prefs.showIntervals = input.showIntervals;
  }
  await db
    .prepare("INSERT INTO settings (key, value, updated_at) VALUES ('study', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .bind(JSON.stringify(prefs), iso(now))
    .run();
  return prefs;
}
