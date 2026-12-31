import {
  checkListeningTest,
  examDueIn,
  examMinutes,
  LISTENING_PART_NUMBERS,
  type ListeningExam,
  type ListeningExams,
  type ListeningExamSummary,
  type ListeningExamTest,
  listeningStats,
  LISTENING_LEVELS,
  LISTENING_LIST,
  type ListeningLevel,
  type ListeningNotes,
  type ListeningPart,
  type ListeningQuestion,
  type ListeningResult,
  type ListeningStats,
  type ListeningTestInput,
  type ListeningTestSummary,
  type ListeningToday,
  type TrapKind,
  type ListeningWord,
  type ListeningWordShown,
} from '../shared/listening';
import { AppError, iso } from './db';
import { withYours } from './fileWords';

// JLPT-style listening (shared/listening.ts; migration 0019_listening). Tests
// come from a file; each question's first answer is the one kept.

interface QuestionRow {
  id: number;
  test_id: number;
  title: string;
  level: ListeningLevel;
  video_id: string;
  part: ListeningPart;
  number: number;
  start_s: number;
  end_s: number;
  options: number;
  next_start: number | null;
  picked: number | null;
}

const QUESTION_SQL = `SELECT q.id, q.test_id, t.title, t.level, t.video_id, q.part, q.number, q.start_s, q.end_s, q.options, a.picked,
    (SELECT MIN(n.start_s) FROM listening_questions n WHERE n.test_id = q.test_id AND n.start_s > q.start_s) AS next_start
  FROM listening_questions q JOIN listening_tests t ON t.id = q.test_id LEFT JOIN listening_answers a ON a.question_id = q.id`;

/**
 * The traps a question can catch you with, as `trapOf` counts them: in
 * parts 1-2 its first (main) trap, in 3-4 any of them. `j` is
 * json_each(q.notes, '$.traps').
 */
const COUNTED_TRAP = `(q.part >= 3 OR j.key = 0)`;
/** The question can catch you with the trap ?3 (any question when ?3 is null). */
const HAS_TRAP = `(?3 IS NULL OR EXISTS (SELECT 1 FROM json_each(q.notes, '$.traps') j WHERE ${COUNTED_TRAP} AND json_extract(j.value, '$.kind') = ?3))`;

const toQuestion = (r: QuestionRow): ListeningQuestion => ({
  id: r.id,
  testId: r.test_id,
  testTitle: r.title,
  level: r.level,
  videoId: r.video_id,
  part: r.part,
  number: r.number,
  start: r.start_s,
  end: r.end_s,
  options: r.options,
  nextStart: r.next_start,
  picked: r.picked,
});

/**
 * The level the day's questions come from: the one chosen ("All" is null),
 * else the hardest with questions left when the day began (so the day keeps
 * one level), as that's the exam ahead.
 */
async function dayLevel(db: D1Database, dayStart: Date): Promise<{ level: ListeningLevel | null; chosen: boolean; levels: ListeningLevel[] }> {
  const [setting, present] = await db.batch<Record<string, unknown>>([
    db.prepare("SELECT value FROM settings WHERE key = 'listening_level'"),
    db
      .prepare(
        `SELECT t.level, SUM(CASE WHEN a.question_id IS NULL OR a.answered_at >= ? THEN 1 ELSE 0 END) AS left
         FROM listening_tests t JOIN listening_questions q ON q.test_id = t.id LEFT JOIN listening_answers a ON a.question_id = q.id
         GROUP BY t.level`,
      )
      .bind(iso(dayStart)),
  ]);
  const rows = present.results as { level: ListeningLevel; left: number }[];
  const levels = LISTENING_LEVELS.filter((l) => rows.some((r) => r.level === l));
  const value = (setting.results[0] as { value: string } | undefined)?.value;
  if (value !== undefined) {
    const level = JSON.parse(value) as ListeningLevel | null;
    if (level === null || levels.includes(level)) return { level, chosen: true, levels };
  }
  const withLeft = levels.filter((l) => rows.some((r) => r.level === l && r.left > 0));
  return { level: withLeft[withLeft.length - 1] ?? null, chosen: false, levels };
}

/** Chooses the level of the day's questions: one, null for every level, or 'auto' for the hardest with questions left. */
export async function setLevel(db: D1Database, value: unknown, now: Date): Promise<{ level: ListeningLevel | null | 'auto' }> {
  if (value === 'auto') {
    await db.prepare("DELETE FROM settings WHERE key = 'listening_level'").run();
    return { level: 'auto' };
  }
  if (value !== null && !LISTENING_LEVELS.includes(value as ListeningLevel)) throw new AppError(400, `level must be one of ${LISTENING_LEVELS.join(', ')}, null for all, or auto`);
  await db
    .prepare("INSERT INTO settings (key, value, updated_at) VALUES ('listening_level', ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .bind(JSON.stringify(value), iso(now))
    .run();
  return { level: value as ListeningLevel | null };
}

/** Every test, in the order added, with how many of its questions you've answered and got right. */
export async function listTests(db: D1Database): Promise<ListeningTestSummary[]> {
  const rows = await db
    .prepare(
      `SELECT t.id, t.level, t.title, t.video_id,
         COUNT(q.id) AS questions, COUNT(a.question_id) AS answered,
         SUM(CASE WHEN a.picked = q.answer THEN 1 ELSE 0 END) AS right
       FROM listening_tests t
       LEFT JOIN listening_questions q ON q.test_id = t.id
       LEFT JOIN listening_answers a ON a.question_id = q.id
       GROUP BY t.id ORDER BY t.id`,
    )
    .all<{ id: number; level: ListeningLevel; title: string; video_id: string; questions: number; answered: number; right: number | null }>();
  return rows.results.map((r) => ({ id: r.id, level: r.level, title: r.title, videoId: r.video_id, questions: r.questions, answered: r.answered, right: r.right ?? 0 }));
}

/**
 * Adds tests, or updates one with the same video: its title and level, and
 * each question by part and number, keeping your answers. A question no
 * longer in the file goes, with your answer to it. All in one batch.
 */
export async function saveTests(db: D1Database, input: unknown, now: Date): Promise<{ added: number; updated: number }> {
  const list = (input as { tests?: unknown } | null)?.tests;
  if (!Array.isArray(list) || list.length === 0) throw new AppError(400, 'the file has no tests');
  const tests: ListeningTestInput[] = list.map((raw, i) => {
    const { test, problems } = checkListeningTest(raw, list.length > 1 ? `test ${i + 1}` : 'test');
    if (!test) throw new AppError(400, problems[0]);
    return test;
  });
  const ids = tests.map((t) => t.videoId);
  if (new Set(ids).size !== ids.length) throw new AppError(400, 'the same video is in the file twice');
  const existing = await db
    .prepare('SELECT video_id FROM listening_tests WHERE video_id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(ids))
    .all<{ video_id: string }>();
  const known = new Set(existing.results.map((r) => r.video_id));

  const statements: D1PreparedStatement[] = [];
  for (const t of tests) {
    statements.push(
      db
        .prepare(
          `INSERT INTO listening_tests (level, title, video_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (video_id) DO UPDATE SET level = excluded.level, title = excluded.title, updated_at = excluded.updated_at`,
        )
        .bind(t.level, t.title, t.videoId, iso(now), iso(now)),
    );
    const testId = '(SELECT id FROM listening_tests WHERE video_id = ?)';
    const keep = JSON.stringify(t.questions.map((q) => `${q.part}:${q.number}`));
    const gone = `SELECT id FROM listening_questions WHERE test_id = ${testId} AND (part || ':' || number) NOT IN (SELECT value FROM json_each(?))`;
    statements.push(db.prepare(`DELETE FROM listening_answers WHERE question_id IN (${gone})`).bind(t.videoId, keep));
    statements.push(db.prepare(`DELETE FROM listening_exam_answers WHERE question_id IN (${gone})`).bind(t.videoId, keep));
    statements.push(db.prepare(`DELETE FROM listening_questions WHERE id IN (${gone})`).bind(t.videoId, keep));
    for (const q of t.questions)
      statements.push(
        db
          .prepare(
            `INSERT INTO listening_questions (test_id, part, number, start_s, end_s, options, answer, transcript, notes, words) VALUES (${testId}, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (test_id, part, number) DO UPDATE SET start_s = excluded.start_s, end_s = excluded.end_s, options = excluded.options,
               answer = CASE WHEN listening_questions.answer_told = 1 AND listening_questions.answer <= excluded.options THEN listening_questions.answer
                 WHEN excluded.answer IS NOT NULL THEN excluded.answer WHEN listening_questions.answer <= excluded.options THEN listening_questions.answer END,
               answer_told = CASE WHEN listening_questions.answer_told = 1 AND listening_questions.answer <= excluded.options THEN 1 ELSE 0 END,
               transcript = excluded.transcript, notes = excluded.notes, words = excluded.words`,
          )
          .bind(t.videoId, q.part, q.number, q.start, q.end, q.options, q.answer, q.transcript, q.notes ? JSON.stringify(q.notes) : null, q.words?.length ? JSON.stringify(q.words) : null),
      );
  }
  await db.batch(statements);
  return { added: tests.length - known.size, updated: known.size };
}

/** Deletes a test, its questions, your answers and its exam. */
export async function deleteTest(db: D1Database, id: number): Promise<void> {
  const found = await db.prepare('SELECT 1 FROM listening_tests WHERE id = ?').bind(id).first();
  if (!found) throw new AppError(404, 'test not found');
  await db.batch([
    db.prepare('DELETE FROM listening_exam_answers WHERE exam_id IN (SELECT id FROM listening_exams WHERE test_id = ?)').bind(id),
    db.prepare('DELETE FROM listening_exams WHERE test_id = ?').bind(id),
    db.prepare('DELETE FROM listening_answers WHERE question_id IN (SELECT id FROM listening_questions WHERE test_id = ?)').bind(id),
    db.prepare('DELETE FROM listening_questions WHERE test_id = ?').bind(id),
    db.prepare('DELETE FROM listening_tests WHERE id = ?').bind(id),
  ]);
}

/**
 * Today's questions: first any you answered before whose right answer isn't
 * known yet (you tell it from the video), then the next ones not yet
 * answered at the day's level (`dayLevel`), in the order the tests were
 * added and in each test's order, as many as are left of `perDay`, and
 * `more` beyond that. With the answers of the last 120 days, for the streak.
 * With `trap`, a practice round instead: `more` (else `perDay`) questions
 * not yet answered that can catch you with that trap, at any level ("What
 * catches you"). Their answers count for the day as any do.
 * The test the next exam takes is left aside while other questions are
 * left, and an exam's test while the exam goes on.
 */
export async function today(db: D1Database, dayStart: Date, now: Date, perDay: number, more = 0, trap: TrapKind | null = null): Promise<ListeningToday> {
  const since = new Date(now.getTime() - 120 * 86_400_000);
  const day = await dayLevel(db, dayStart);
  const { chosen, levels } = day;
  const level = trap ? null : day.level;
  const [counts, recent, untold] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM listening_answers WHERE answered_at >= ?1) AS today,
           (SELECT COUNT(*) FROM listening_questions q JOIN listening_tests t ON t.id = q.test_id
              WHERE (?2 IS NULL OR t.level = ?2) AND ${HAS_TRAP} AND NOT EXISTS (SELECT 1 FROM listening_answers a WHERE a.question_id = q.id)) AS left,
           (SELECT COUNT(*) FROM listening_questions q WHERE NOT EXISTS (SELECT 1 FROM listening_answers a WHERE a.question_id = q.id)) AS left_all,
           (SELECT COUNT(*) FROM listening_questions) AS total`,
      )
      .bind(iso(dayStart), level, trap),
    db.prepare('SELECT answered_at FROM listening_answers WHERE answered_at >= ? ORDER BY answered_at').bind(iso(since)),
    // Those still waiting for their answer to be told come with the day's questions, not a practice round.
    db
      .prepare(
        `${QUESTION_SQL} WHERE ?1 IS NULL AND a.picked IS NOT NULL AND q.answer IS NULL
           AND NOT ${EXAM_GOING} ORDER BY a.answered_at`,
      )
      .bind(trap),
  ]);
  const { today: answeredToday, left, left_all: leftAll, total } = counts.results[0] as { today: number; left: number; left_all: number; total: number };
  const wanted = trap ? more || perDay : Math.max(0, perDay - answeredToday) + more;
  // The next exam's test is left aside while other questions are left, and an exam's test while it goes on.
  const [exam, reserved] = await Promise.all([examState(db, day.level, dayStart), nextExamTest(db, day.level)]);
  const open = `a.picked IS NULL AND (?1 IS NULL OR t.level = ?1) AND ${HAS_TRAP} AND NOT ${EXAM_GOING}`;
  // Aside only while the same choice has other questions left (in a trap round too).
  const others = reserved
    ? await db
        .prepare(`SELECT 1 FROM listening_questions q JOIN listening_tests t ON t.id = q.test_id LEFT JOIN listening_answers a ON a.question_id = q.id WHERE ${open} AND t.id <> ?2 LIMIT 1`)
        .bind(level, reserved.testId, trap)
        .first()
    : null;
  const aside = others ? reserved!.testId : null;
  const rows = wanted
    ? await db
        .prepare(`${QUESTION_SQL} WHERE ${open} AND (?4 IS NULL OR t.id <> ?4) ORDER BY t.id, q.part, q.number LIMIT ?2`)
        .bind(level, wanted, trap, aside)
        .all<QuestionRow>()
    : { results: [] };
  return {
    questions: [...(untold.results as unknown as QuestionRow[]), ...rows.results].map(toQuestion),
    answeredToday,
    level,
    chosen,
    levels,
    left,
    leftAll,
    total,
    answeredAt: recent.results.map((r) => (r as { answered_at: string }).answered_at),
    exam,
  };
}

interface AnswerRow {
  answer: number | null;
  options: number;
  transcript: string;
  notes: string | null;
  picked: number | null;
}

const ANSWER_SQL = 'SELECT q.answer, q.options, q.transcript, q.notes, a.picked FROM listening_questions q LEFT JOIN listening_answers a ON a.question_id = q.id WHERE q.id = ?';

const result = (r: AnswerRow, picked: number): ListeningResult => ({
  picked,
  answer: r.answer,
  correct: r.answer === null ? null : r.answer === picked,
  transcript: r.transcript,
  notes: r.notes ? (JSON.parse(r.notes) as ListeningNotes) : null,
});

/**
 * Keeps your first answer to a question and tells you the right one with
 * what was said. Answering it again changes nothing: the first listen counts.
 */
export async function answer(db: D1Database, questionId: number, picked: unknown, now: Date): Promise<ListeningResult> {
  const row = await db.prepare(ANSWER_SQL).bind(questionId).first<AnswerRow>();
  if (!row) throw new AppError(404, 'question not found');
  if (!Number.isInteger(picked) || (picked as number) < 1 || (picked as number) > row.options) throw new AppError(400, `picked must be 1–${row.options}`);
  if (row.picked !== null) return result(row, row.picked);
  // Two answers at once: the first stored is the one kept, and the one told back.
  const kept = await db
    .prepare('INSERT INTO listening_answers (question_id, picked, answered_at) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET picked = picked RETURNING picked')
    .bind(questionId, picked, iso(now))
    .first<{ picked: number }>();
  return result(row, kept!.picked);
}

/**
 * Sets the right answer of a question as the video shows it: once when the
 * file didn't have it, or, with `fix`, in place of the file's (a drafted
 * answer can be wrong). Yours stays when a newer file comes, unless that
 * file gives the question fewer answers than yours.
 */
export async function setAnswer(db: D1Database, questionId: number, value: unknown, fix = false): Promise<ListeningResult> {
  const row = await db.prepare(ANSWER_SQL).bind(questionId).first<AnswerRow>();
  if (!row) throw new AppError(404, 'question not found');
  if (row.picked === null) throw new AppError(409, 'answer the question first');
  if (row.answer !== null && !fix) throw new AppError(409, 'its answer is already known');
  if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > row.options) throw new AppError(400, `answer must be 1–${row.options}`);
  await db
    .prepare(`UPDATE listening_questions SET answer = ?, answer_told = 1 WHERE id = ?${fix ? '' : ' AND answer IS NULL'}`)
    .bind(value, questionId)
    .run();
  return result({ ...row, answer: value as number }, row.picked);
}

/** Moves where a question ends (it stopped too early or too late), in seconds into the video. Adding its test's file again puts back the file's end. */
export async function setEnd(db: D1Database, questionId: number, value: unknown): Promise<{ end: number }> {
  const row = await db.prepare('SELECT start_s FROM listening_questions WHERE id = ?').bind(questionId).first<{ start_s: number }>();
  if (!row) throw new AppError(404, 'question not found');
  const end = typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 10) / 10 : NaN;
  if (!(end > row.start_s && end <= row.start_s + 600)) throw new AppError(400, 'end must come after the start, within 10 minutes');
  await db.prepare('UPDATE listening_questions SET end_s = ? WHERE id = ?').bind(end, questionId).run();
  return { end };
}

/** "What catches you": your first answers whose right answer is known, by part and by trap. */
export async function stats(db: D1Database): Promise<ListeningStats> {
  const [answers, left] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT q.part, q.answer, a.picked, q.notes FROM listening_answers a JOIN listening_questions q ON q.id = a.question_id WHERE q.answer IS NOT NULL'),
    db.prepare(
      `SELECT json_extract(j.value, '$.kind') AS kind, COUNT(DISTINCT q.id) AS n FROM listening_questions q, json_each(q.notes, '$.traps') j
       WHERE ${COUNTED_TRAP} AND NOT EXISTS (SELECT 1 FROM listening_answers a WHERE a.question_id = q.id) GROUP BY kind`,
    ),
  ]);
  const rows = answers.results as { part: ListeningPart; answer: number; picked: number; notes: string | null }[];
  return listeningStats(
    rows.map((r) => ({ ...r, notes: r.notes ? (JSON.parse(r.notes) as ListeningNotes) : null })),
    Object.fromEntries((left.results as { kind: TrapKind; n: number }[]).map((r) => [r.kind, r.n])),
  );
}

/**
 * A question's words (from its file), once you've answered it, each with
 * the word you have for it (whatever its status) and a list it's in:
 * Listening when it's there, else the first by name.
 */
export async function questionWords(db: D1Database, questionId: number): Promise<ListeningWordShown[]> {
  const row = await db
    .prepare('SELECT q.words, a.picked FROM listening_questions q LEFT JOIN listening_answers a ON a.question_id = q.id WHERE q.id = ?')
    .bind(questionId)
    .first<{ words: string | null; picked: number | null }>();
  if (!row) throw new AppError(404, 'question not found');
  if (row.picked === null) throw new AppError(409, 'answer the question first');
  const words = row.words ? (JSON.parse(row.words) as ListeningWord[]) : [];
  return withYours(db, words, LISTENING_LIST);
}

// The exam (Mikita, 22 Dec: a whole section timed, every two weeks or so; 30
// Dec, from a test not heard yet). One goes on at a time; the next takes the
// newest test of the day's level that has no answers, which the day's
// questions leave aside while other questions are left.

/** Hardest level first: N1 ranks lowest (LISTENING_LEVELS, easiest first, reversed). */
const LEVEL_RANK = `instr('${[...LISTENING_LEVELS].reverse().join('')}', t.level)`;

/** The test `t` has an exam going on. */
const EXAM_GOING = `EXISTS (SELECT 1 FROM listening_exams e WHERE e.test_id = t.id AND e.finished_at IS NULL)`;

/** A test with questions, none answered, never an exam: the exam's. */
const UNHEARD = `EXISTS (SELECT 1 FROM listening_questions q WHERE q.test_id = t.id)
  AND NOT EXISTS (SELECT 1 FROM listening_questions q JOIN listening_answers a ON a.question_id = q.id WHERE q.test_id = t.id)
  AND NOT EXISTS (SELECT 1 FROM listening_exams e WHERE e.test_id = t.id)`;

/** The test the next exam takes: the newest not heard at `level`, or at the hardest level that has one when `level` is null. */
async function nextExamTest(db: D1Database, level: ListeningLevel | null): Promise<ListeningExamTest | null> {
  const t = await db
    .prepare(`SELECT t.id, t.level, t.title FROM listening_tests t WHERE (?1 IS NULL OR t.level = ?1) AND ${UNHEARD} ORDER BY ${LEVEL_RANK}, t.id DESC LIMIT 1`)
    .bind(level)
    .first<{ id: number; level: ListeningLevel; title: string }>();
  if (!t) return null;
  const qs = await db.prepare('SELECT part, start_s AS start, end_s AS end FROM listening_questions WHERE test_id = ?').bind(t.id).all<{ part: ListeningPart; start: number; end: number }>();
  return { testId: t.id, level: t.level, title: t.title, questions: qs.results.length, minutes: examMinutes(qs.results) };
}

interface ExamRow {
  id: number;
  test_id: number;
  level: ListeningLevel;
  title: string;
  started_at: string;
  finished_at: string | null;
}

const EXAM_SQL = 'SELECT e.id, e.test_id, t.level, t.title, e.started_at, e.finished_at FROM listening_exams e JOIN listening_tests t ON t.id = e.test_id';

/** Each exam's score by part, from its questions' answers and what you picked in it. */
async function summaries(db: D1Database, exams: ExamRow[]): Promise<ListeningExamSummary[]> {
  if (!exams.length) return [];
  const rows = await db
    .prepare(
      `SELECT e.id AS exam_id, q.part, q.answer, x.picked
       FROM listening_exams e JOIN listening_questions q ON q.test_id = e.test_id
       LEFT JOIN listening_exam_answers x ON x.exam_id = e.id AND x.question_id = q.id
       WHERE e.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(exams.map((e) => e.id)))
    .all<{ exam_id: number; part: ListeningPart; answer: number | null; picked: number | null }>();
  return exams.map((e) => {
    const mine = rows.results.filter((r) => r.exam_id === e.id);
    const parts = LISTENING_PART_NUMBERS.filter((p) => mine.some((r) => r.part === p)).map((part) => {
      const of = mine.filter((r) => r.part === part);
      const known = of.filter((r) => r.answer !== null);
      return { part, total: of.length, known: known.length, unknown: of.length - known.length, right: known.filter((r) => r.picked === r.answer).length };
    });
    return { id: e.id, testId: e.test_id, level: e.level, title: e.title, startedAt: e.started_at, finishedAt: e.finished_at, parts };
  });
}

/** The exam card: the one going on, the test the next would take, when it's due, and the exams taken (latest first). */
export async function exams(db: D1Database, dayStart: Date): Promise<ListeningExams> {
  const { level } = await dayLevel(db, dayStart);
  const [rows, next] = await Promise.all([db.prepare(`${EXAM_SQL} ORDER BY e.started_at DESC`).all<ExamRow>(), nextExamTest(db, level)]);
  const all = await summaries(db, rows.results);
  const taken = all.filter((e) => e.finishedAt !== null);
  return { going: all.find((e) => e.finishedAt === null) ?? null, next, dueIn: examDueIn(taken[0]?.finishedAt ?? null, dayStart), taken };
}

/** Whether an exam is going on or due, for the day's card. */
async function examState(db: D1Database, level: ListeningLevel | null, dayStart: Date): Promise<'going' | 'due' | null> {
  const row = await db
    .prepare('SELECT SUM(finished_at IS NULL) AS going, MAX(finished_at) AS last FROM listening_exams')
    .first<{ going: number | null; last: string | null }>();
  if (row?.going) return 'going';
  if (examDueIn(row?.last ?? null, dayStart) > 0) return null;
  return (await nextExamTest(db, level)) ? 'due' : null;
}

/** Starts the exam on a test not heard yet; one at a time. */
export async function startExam(db: D1Database, testId: number, now: Date): Promise<ListeningExam> {
  const going = await db.prepare('SELECT id FROM listening_exams WHERE finished_at IS NULL').first<{ id: number }>();
  if (going) throw new AppError(409, 'an exam is going on: finish it first');
  const test = await db.prepare(`SELECT t.id FROM listening_tests t WHERE t.id = ? AND ${UNHEARD}`).bind(testId).first();
  if (!test) throw new AppError(409, 'the exam takes a test none of whose questions you have heard');
  // Two starts at once: the unique indexes keep one exam a test and one going on.
  const row = await db
    .prepare('INSERT INTO listening_exams (test_id, started_at) VALUES (?, ?) RETURNING id')
    .bind(testId, iso(now))
    .first<{ id: number }>()
    .catch((e: Error) => {
      if (/UNIQUE/i.test(e.message)) throw new AppError(409, 'an exam is going on: finish it first');
      throw e;
    });
  return exam(db, row!.id);
}

/** An exam with its questions in order; their right answers once it's finished. */
export async function exam(db: D1Database, id: number): Promise<ListeningExam> {
  const row = await db.prepare(`${EXAM_SQL} WHERE e.id = ?`).bind(id).first<ExamRow>();
  if (!row) throw new AppError(404, 'exam not found');
  const [summary] = await summaries(db, [row]);
  const qs = await db
    .prepare(
      `SELECT r.*, x.question_id IS NOT NULL AS answered, x.picked AS exam_picked, q.answer
       FROM (${QUESTION_SQL} WHERE q.test_id = ?1) r
       JOIN listening_questions q ON q.id = r.id
       LEFT JOIN listening_exam_answers x ON x.exam_id = ?2 AND x.question_id = r.id
       ORDER BY r.part, r.number`,
    )
    .bind(row.test_id, id)
    .all<QuestionRow & { answered: number; exam_picked: number | null; answer: number | null }>();
  const finished = row.finished_at !== null;
  return {
    ...summary,
    questions: qs.results.map((r) => ({ ...toQuestion(r), answered: r.answered === 1, examPicked: r.exam_picked, answer: finished ? r.answer : null })),
  };
}

/**
 * Keeps what you picked for an exam's question (null: no answer in time),
 * once; a pick is also the question's first answer, as any listen is. The
 * exam is finished with its last question.
 */
export async function examAnswer(db: D1Database, examId: number, questionId: number, picked: unknown, now: Date): Promise<{ finished: boolean }> {
  const q = await db
    .prepare('SELECT q.options, e.finished_at FROM listening_exams e JOIN listening_questions q ON q.test_id = e.test_id AND q.id = ? WHERE e.id = ?')
    .bind(questionId, examId)
    .first<{ options: number; finished_at: string | null }>();
  if (!q) throw new AppError(404, 'question not found in this exam');
  if (q.finished_at !== null) throw new AppError(409, 'the exam is finished');
  if (picked !== null && (!Number.isInteger(picked) || (picked as number) < 1 || (picked as number) > q.options)) throw new AppError(400, `picked must be 1–${q.options}, or null for no answer`);
  const at = iso(now);
  const statements: D1PreparedStatement[] = [];
  // The question's first answer, only with the exam's first word on it (a pick after "no answer in time" changes neither).
  if (picked !== null)
    statements.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO listening_answers (question_id, picked, answered_at)
           SELECT ?1, ?2, ?3 WHERE NOT EXISTS (SELECT 1 FROM listening_exam_answers WHERE exam_id = ?4 AND question_id = ?1)`,
        )
        .bind(questionId, picked, at, examId),
    );
  statements.push(db.prepare('INSERT OR IGNORE INTO listening_exam_answers (exam_id, question_id, picked, answered_at) VALUES (?, ?, ?, ?)').bind(examId, questionId, picked, at));
  statements.push(
    db
      .prepare(
        `UPDATE listening_exams SET finished_at = ?1 WHERE id = ?2 AND finished_at IS NULL
           AND (SELECT COUNT(*) FROM listening_exam_answers WHERE exam_id = ?2) >= (SELECT COUNT(*) FROM listening_questions WHERE test_id = listening_exams.test_id)`,
      )
      .bind(at, examId),
  );
  await db.batch(statements);
  const done = await db.prepare('SELECT finished_at FROM listening_exams WHERE id = ?').bind(examId).first<{ finished_at: string | null }>();
  return { finished: done?.finished_at != null };
}

/** Ends an exam where it is (the video won't play, or you stop): the questions not reached stay unheard. */
export async function finishExam(db: D1Database, id: number, now: Date): Promise<ListeningExam> {
  const r = await db.prepare('UPDATE listening_exams SET finished_at = ? WHERE id = ? AND finished_at IS NULL').bind(iso(now), id).run();
  if (!r.meta.changes) {
    const found = await db.prepare('SELECT 1 FROM listening_exams WHERE id = ?').bind(id).first();
    if (!found) throw new AppError(404, 'exam not found');
  }
  return exam(db, id);
}
