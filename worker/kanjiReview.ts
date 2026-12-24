import { usedReadings } from '../shared/kanjiCourse';
import type { KanjiEntry } from '../shared/kanjiEntry';
import {
  askedReadings,
  KANJI_NEW_PER_DAY,
  KANJI_PER_GO,
  pickToday,
  sideKey,
  sidesOf,
  wordFor,
  type AskedReadings,
  type KanjiCardRow,
  type KanjiReviewInfo,
  type KanjiReviewQueue,
  type KanjiSide,
  type KanjiVector,
} from '../shared/kanjiReview';
import { lessonWordsWith, toTestWord, type TestWord } from '../shared/kanjiTest';
import { capForHint, graduate, intervals, review, type Grade, type StoredCard } from '../shared/scheduler';
import { AppError, iso, toWord, type WordRow } from './db';
import { kanjiParam } from './kanjiPages';
import { kanjiTestWords } from './kanjiPractice';
import { listCourses } from './kanjiCourses';
import { kanjiEntries } from './dict';

// Kanji review (shared/kanjiReview.ts; migration 0012_kanji_cards). A
// kanji's cards are made when review first needs them: each side it should
// have (its readings follow your lesson words, which change as you link
// words), for each kanji introduced. A kanji introduced today starts the
// next day.

/** Words shown with a kanji in review (a writing question asks one of them in kana). */
const WORDS_PER_KANJI = 5;

/** A kanji with the readings review asks, and why. */
interface KanjiForReview {
  literal: string;
  entry: KanjiEntry;
  used: string[];
  byHand: Map<string, boolean>;
  readings: AskedReadings;
  words: TestWord[];
  /** The words a reading may be asked in: its lesson words, then your other words in review with it (in another lesson or list). */
  prompts: TestWord[];
}

/**
 * For these kanji (those the dictionary has), the readings to ask: the ones
 * the words of their lessons use (as in a batch's introduction), and any
 * switched on or off by hand.
 */
async function forReview(study: D1Database, dict: D1Database, literals: readonly string[]): Promise<KanjiForReview[]> {
  if (!literals.length) return [];
  const wanted = new Set(literals);
  const [entries, courses, byHandRows, inReviewRows] = await Promise.all([
    kanjiEntries(dict, [...wanted]),
    listCourses(study),
    study.prepare('SELECT literal, reading, asked FROM kanji_readings').all<{ literal: string; reading: string; asked: number }>(),
    study.prepare("SELECT * FROM words WHERE status = 'graduated' AND leech_at IS NULL AND kanji IS NOT NULL AND kanji != '' ORDER BY source_order").all<WordRow>(),
  ]);
  const inReview = inReviewRows.results.map((r) => toTestWord(toWord(r)));
  const words = new Map<string, Map<number, TestWord>>();
  for (const course of courses) {
    const lessons = course.lessons.filter((l) => [...l.kanji].some((k) => wanted.has(k)));
    if (!lessons.length) continue;
    const courseWords = (await kanjiTestWords(study, course.listId, course.id)).map(toTestWord);
    for (const lesson of lessons) {
      for (const k of [...lesson.kanji].filter((c) => wanted.has(c))) {
        const mine = words.get(k) ?? new Map<number, TestWord>();
        for (const w of lessonWordsWith(courseWords, lesson.id, [k])) mine.set(w.id, w);
        words.set(k, mine);
      }
    }
  }
  return entries.map((entry) => {
    const theirs = [...(words.get(entry.literal)?.values() ?? [])];
    // Linked words first: they're the lesson's own.
    theirs.sort((a, b) => Number(!a.lessons?.length) - Number(!b.lessons?.length));
    const used = usedReadings(entry, theirs);
    const byHand = new Map(byHandRows.results.filter((r) => r.literal === entry.literal).map((r) => [r.reading, r.asked === 1]));
    const mine = new Set(theirs.map((w) => w.id));
    const prompts = [...theirs, ...inReview.filter((w) => !mine.has(w.id) && w.kanji.includes(entry.literal))];
    return { literal: entry.literal, entry, used, byHand, readings: askedReadings(entry, used, byHand), words: theirs, prompts };
  });
}

/** The kanji introduced, in the order they were (a batch in its lesson's order: the first course and lesson that teach it). */
async function introduced(study: D1Database): Promise<{ literal: string; introducedAt: string }[]> {
  const rows = await study
    .prepare(
      `SELECT k.literal, k.introduced_at AS introducedAt,
         (SELECT printf('%06d %06d %06d', c.position, l.position, lk.position) FROM kanji_lesson_kanji lk
          JOIN kanji_lessons l ON l.id = lk.lesson_id JOIN kanji_courses c ON c.id = lk.course_id
          WHERE lk.literal = k.literal ORDER BY 1 LIMIT 1) AS place
       FROM kanji k WHERE k.introduced_at IS NOT NULL ORDER BY k.introduced_at, place`,
    )
    .all<{ literal: string; introducedAt: string }>();
  return rows.results.map(({ literal, introducedAt }) => ({ literal, introducedAt }));
}

interface CardRow extends KanjiCardRow {
  fsrs: string;
}

// A card carried on from an old on/kun card (0015) has that card's history too.
const LOGGED = 'SELECT 1 FROM kanji_review_log g WHERE g.card_id IN (kanji_cards.id, kanji_cards.carried_from)';
const REVIEWED = `EXISTS (${LOGGED})`;

/** Every kanji card, whether it was ever graded and whether this study day. */
async function cardsOf(study: D1Database, dayStart: Date): Promise<CardRow[]> {
  const rows = await study
    .prepare(
      `SELECT id AS cardId, literal, vector, reading, due, fsrs, ${REVIEWED} AS reviewed,
         EXISTS (${LOGGED} AND g.reviewed_at >= ?) AS reviewedToday
       FROM kanji_cards`,
    )
    .bind(iso(dayStart))
    .all<Omit<CardRow, 'reviewed' | 'reviewedToday'> & { reviewed: number; reviewedToday: number }>();
  return rows.results.map((r) => ({ ...r, reviewed: r.reviewed === 1, reviewedToday: r.reviewedToday === 1 }));
}

/** Cards made in one INSERT: D1 takes at most 100 bound values a query. */
const CARDS_PER_INSERT = 11;

/**
 * Makes the cards these kanji lack, one per side. A batch's check (or "I
 * know these") counts as the card's first review, as finishing a page does
 * for a word's cards (graduate), so the first gaps grow 1, 2, 4, 8 days as
 * a word's do. Due now, or at the end of the study day for a kanji
 * introduced during it. Cards of a side a kanji no longer has stay (with
 * their history), unasked.
 */
async function addMissingCards(
  study: D1Database,
  kanji: readonly { literal: string; introducedAt: string; sides: readonly KanjiSide[] }[],
  have: readonly CardRow[],
  dayStart: Date,
  dayEnd: Date,
  now: Date,
): Promise<boolean> {
  const existing = new Map(have.map((c) => [`${c.literal}:${sideKey(c)}`, c]));
  // The old on/kun cards are carried on from only on the first run after 0015, which makes every
  // introduced kanji's reading cards at once; a reading that comes later starts fresh, as any new card.
  const firstSplit = !have.some((c) => c.reading);
  const missing = kanji.flatMap((k) => k.sides.filter((s) => !existing.has(`${k.literal}:${sideKey(s)}`)).map((side) => ({ ...k, side })));
  if (!missing.length) return false;
  const rows = missing.map((m) => {
    // The first reading cards of a kind go on from its card from before readings had their own (0015), so they don't all come due at once.
    const old = m.side.reading && firstSplit ? existing.get(`${m.literal}:${sideKey({ vector: m.side.vector, reading: '' })}`) : undefined;
    const card = old ? (JSON.parse(old.fsrs) as StoredCard) : graduate(now, m.introducedAt >= iso(dayStart) ? dayEnd : now);
    return [m.literal, m.side.vector, m.side.reading, card.due, card.state, card.lapses, JSON.stringify(card), iso(now), old?.cardId ?? null];
  });
  const inserts = [];
  for (let i = 0; i < rows.length; i += CARDS_PER_INSERT) {
    const chunk = rows.slice(i, i + CARDS_PER_INSERT);
    inserts.push(
      study
        .prepare(`INSERT OR IGNORE INTO kanji_cards (literal, vector, reading, due, state, lapses, fsrs, created_at, carried_from) VALUES ${chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`)
        .bind(...chunk.flat()),
    );
  }
  await study.batch(inserts);
  return true;
}

/** Today's kanji with their sides to ask, after making any cards they lack. */
async function today(study: D1Database, dict: D1Database, dayStart: Date, dayEnd: Date, now: Date, newPerDay = KANJI_NEW_PER_DAY) {
  const list = await introduced(study);
  const kanji = await forReview(study, dict, list.map((k) => k.literal));
  const at = new Map(list.map((k) => [k.literal, k.introducedAt]));
  // In the order they were introduced (forReview has the dictionary's).
  const byLiteral = new Map(kanji.map((k) => [k.literal, k]));
  const ordered = list.flatMap((k) => byLiteral.get(k.literal) ?? []);
  const sides = new Map(ordered.map((k) => [k.literal, sidesOf(k.readings)]));
  let cards = await cardsOf(study, dayStart);
  if (await addMissingCards(study, ordered.map((k) => ({ literal: k.literal, introducedAt: at.get(k.literal)!, sides: sides.get(k.literal)! })), cards, dayStart, dayEnd, now)) {
    cards = await cardsOf(study, dayStart);
  }
  // A kanji introduced today starts tomorrow, also when it had cards before (introduced again).
  const asked = new Map([...sides].filter(([literal]) => at.get(literal)! < iso(dayStart)).map(([literal, s]) => [literal, s.map(sideKey)]));
  // New kanji started today: their first review was today.
  const started = await study
    .prepare('SELECT COUNT(*) AS n FROM (SELECT literal FROM kanji_review_log GROUP BY literal HAVING MIN(reviewed_at) >= ?)')
    .bind(iso(dayStart))
    .first<{ n: number }>();
  const picked = pickToday(cards, asked, { dayEnd, newToday: started?.n ?? 0, newPerDay });
  return { picked, byLiteral, sides, cards: new Map(cards.map((c) => [c.cardId, c])) };
}

/** How many kanji are due today, for Home. */
export async function kanjiReviewCount(study: D1Database, dict: D1Database, dayStart: Date, dayEnd: Date, now: Date): Promise<{ due: number; introduced: number }> {
  const { picked, byLiteral } = await today(study, dict, dayStart, dayEnd, now);
  return { due: picked.length, introduced: byLiteral.size };
}

/** Today's kanji to review, KANJI_PER_GO at a time, with what their questions need. */
export async function kanjiReviewQueue(study: D1Database, dict: D1Database, dayStart: Date, dayEnd: Date, now: Date, newPerDay = KANJI_NEW_PER_DAY): Promise<KanjiReviewQueue> {
  const { picked, byLiteral, sides, cards } = await today(study, dict, dayStart, dayEnd, now, newPerDay);
  const go = picked.slice(0, KANJI_PER_GO);
  const hooks = await kanjiHooks(study, go.map((k) => k.literal));
  return {
    total: picked.length,
    items: go.map(({ literal, cards: due }) => {
      const k = byLiteral.get(literal)!;
      return {
        literal,
        entry: k.entry,
        hook: hooks.get(literal) ?? null,
        readings: k.readings,
        words: k.words.slice(0, WORDS_PER_KANJI),
        cards: due.map((c) => {
          const fsrs = JSON.parse(cards.get(c.cardId)!.fsrs) as StoredCard;
          const side = sides.get(literal)!.find((s) => sideKey(s) === sideKey(c))!;
          return {
            cardId: c.cardId,
            vector: c.vector,
            reading: c.reading,
            readings: side.readings,
            // A reading is asked in one of your words that reads the kanji so, the next one each review.
            word: side.reading ? wordFor(side, k.prompts, (w) => usedReadings(k.entry, [w]), fsrs.reps, (w) => w.learned === true) : null,
            due: c.due,
            intervals: intervals(fsrs, now),
          };
        }),
      };
    }),
  };
}

async function kanjiHooks(study: D1Database, literals: readonly string[]): Promise<Map<string, string>> {
  if (!literals.length) return new Map();
  const rows = await study
    .prepare(`SELECT literal, hook FROM kanji WHERE hook IS NOT NULL AND literal IN (${literals.map(() => '?').join(', ')})`)
    .bind(...literals)
    .all<{ literal: string; hook: string }>();
  return new Map(rows.results.map((r) => [r.literal, r.hook]));
}

export interface KanjiReviewInput {
  cardId: number;
  rating: Grade;
  answer: string | null;
  correct: boolean | null;
  durationMs: number | null;
  /** A reading's hint (the word's meaning) was looked at: the grade is capped at Hard, as a word's page hint is. */
  hintUsed?: boolean;
  /** The card's due date when it was shown: an answer that already got through changes nothing the second time. */
  due: string | null;
}

/** Grades one side of a kanji, as a word's card is graded (shared/scheduler.ts). */
export async function submitKanjiReview(study: D1Database, given: KanjiReviewInput, now: Date): Promise<{ due: string; rating: Grade }> {
  const input = { ...given, rating: capForHint(given.rating, Boolean(given.hintUsed)) };
  const row = await study
    .prepare('SELECT id, literal, vector, reading, due, fsrs FROM kanji_cards WHERE id = ?')
    .bind(input.cardId)
    .first<{ id: number; literal: string; vector: string; reading: string; due: string; fsrs: string }>();
  if (!row) throw new AppError(404, 'kanji card not found');
  if (input.due && row.due !== input.due) return { due: row.due, rating: input.rating };
  const before = JSON.parse(row.fsrs) as StoredCard;
  const after = review(before, input.rating, now);
  // Both writes hold only while the card is as read above, so two tries racing each other grade once.
  const [logged] = await study.batch([
    study
      .prepare(
        `INSERT INTO kanji_review_log (card_id, literal, vector, reading, rating, state_before, answer, correct, duration_ms, reviewed_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM kanji_cards WHERE id = ? AND due = ?)`,
      )
      .bind(
        row.id,
        row.literal,
        row.vector,
        row.reading,
        input.rating,
        before.state,
        input.answer,
        input.correct === null ? null : input.correct ? 1 : 0,
        input.durationMs,
        iso(now),
        row.id,
        row.due,
      ),
    study
      .prepare('UPDATE kanji_cards SET due = ?, state = ?, lapses = ?, fsrs = ? WHERE id = ? AND due = ?')
      .bind(after.due, after.state, after.lapses, JSON.stringify(after), row.id, row.due),
  ]);
  if (!logged.meta.changes) {
    const current = await study.prepare('SELECT due FROM kanji_cards WHERE id = ?').bind(row.id).first<{ due: string }>();
    return { due: current!.due, rating: input.rating };
  }
  return { due: after.due, rating: input.rating };
}

/** A kanji's review for its page: the readings asked and why, and its cards. */
export async function kanjiReviewInfo(study: D1Database, dict: D1Database, literal: string): Promise<KanjiReviewInfo | null> {
  const [[k], row, cards] = await Promise.all([
    forReview(study, dict, [literal]),
    study.prepare('SELECT introduced_at FROM kanji WHERE literal = ?').bind(literal).first<{ introduced_at: string | null }>(),
    study
      .prepare(`SELECT vector, reading, due, ${REVIEWED} AS reviewed FROM kanji_cards WHERE literal = ?`)
      .bind(literal)
      .all<{ vector: KanjiVector; reading: string; due: string; reviewed: number }>(),
  ]);
  if (!k) return null;
  const sides = sidesOf(k.readings);
  return {
    introduced: Boolean(row?.introduced_at),
    used: k.used,
    byHand: Object.fromEntries(k.byHand),
    readings: k.readings,
    // The sides it has now, in asking order; one whose card review hasn't made yet is new.
    cards: row?.introduced_at
      ? sides.map(({ vector, reading }) => {
          const card = cards.results.find((c) => sideKey(c) === sideKey({ vector, reading }));
          return card ? { vector, reading, due: card.due, reviewed: card.reviewed === 1 } : { vector, reading, due: null, reviewed: false };
        })
      : [],
  };
}

/**
 * Switches a reading of a kanji on or off for review by hand (asked true or
 * false), or back to following your words (null).
 */
export async function setKanjiReading(study: D1Database, dict: D1Database, literalParam: string, body: unknown, now: Date): Promise<KanjiReviewInfo> {
  const literal = kanjiParam(literalParam);
  const { reading, asked } = (body && typeof body === 'object' ? body : {}) as { reading?: unknown; asked?: unknown };
  if (asked !== null && typeof asked !== 'boolean') throw new AppError(400, 'asked must be true, false or null');
  const [entry] = await kanjiEntries(dict, [literal]);
  if (!entry) throw new AppError(404, 'kanji not in the dictionary');
  if (typeof reading !== 'string' || ![...entry.on, ...entry.kun].includes(reading)) throw new AppError(400, `reading must be one of ${literal}'s readings`);
  await (asked === null
    ? study.prepare('DELETE FROM kanji_readings WHERE literal = ? AND reading = ?').bind(literal, reading)
    : study
        .prepare(
          `INSERT INTO kanji_readings (literal, reading, asked, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT (literal, reading) DO UPDATE SET asked = excluded.asked, updated_at = excluded.updated_at`,
        )
        .bind(literal, reading, asked ? 1 : 0, iso(now))
  ).run();
  return (await kanjiReviewInfo(study, dict, literal))!;
}

/** End-to-end tests only: the introduced kanji as if introduced yesterday, and every kanji card due now (or only the `vectors` sides, the others in a week). */
export async function makeKanjiDue(study: D1Database, now: Date, vectors?: readonly string[]): Promise<void> {
  const yesterday = iso(new Date(now.getTime() - 86_400_000));
  const later = iso(new Date(now.getTime() + 7 * 86_400_000));
  const cards = await study.prepare('SELECT id, vector, fsrs FROM kanji_cards').all<{ id: number; vector: string; fsrs: string }>();
  const dueOf = (vector: string) => (!vectors || vectors.includes(vector) ? iso(now) : later);
  await study.batch([
    study.prepare('UPDATE kanji SET introduced_at = ? WHERE introduced_at IS NOT NULL').bind(yesterday),
    ...cards.results.map((r) =>
      study.prepare('UPDATE kanji_cards SET due = ?, fsrs = ? WHERE id = ?').bind(dueOf(r.vector), JSON.stringify({ ...(JSON.parse(r.fsrs) as StoredCard), due: dueOf(r.vector) }), r.id),
    ),
  ]);
}
