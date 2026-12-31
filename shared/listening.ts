// JLPT-style listening (Mikita, 22 Dec 2026: listening is his weakest skill;
// N5 passed, N4 not yet). Practice tests from YouTube are played a question
// at a time, once, as in the exam: pick an answer, then see the answer and
// read what was said. A few questions a day keep a habit going, so the next
// N4 isn't a gamble.
//
// The tests come in as a file (one test or several, JSON) made from a
// video's captions and checked by hand: the repository is public, so no
// transcripts are kept in it.

import { checkWords, haveWord, MAX_WORDS, type FileWord, type FileWordShown } from './fileWords.ts';
import { studyDay } from './study.ts';

/** The four parts (問題) of a JLPT N5 or N4 listening section. */
export const LISTENING_PARTS: Record<ListeningPart, { ja: string; en: string; hint: string }> = {
  1: { ja: '課題理解', en: 'Task', hint: 'Listen to the question, then the talk. Pick what the person will do.' },
  2: { ja: 'ポイント理解', en: 'Key point', hint: 'Listen to the question, then the talk. Pick the detail it asks for.' },
  3: { ja: '発話表現', en: 'What do you say', hint: 'Look at the picture. Pick what the person with the arrow says.' },
  4: { ja: '即時応答', en: 'Quick reply', hint: 'No picture. Pick the best reply.' },
};
export type ListeningPart = 1 | 2 | 3 | 4;
export const LISTENING_PART_NUMBERS: readonly ListeningPart[] = [1, 2, 3, 4];

export const LISTENING_LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const;
export type ListeningLevel = (typeof LISTENING_LEVELS)[number];

/** How long "Show it in the video" plays at most, in seconds. */
export const ANSWER_SHOWN_FOR = 20;
/** How long before the next question's number its bell rings, in seconds. */
export const BELL_BEFORE = 3;

/**
 * Where "Show it in the video" stops: the video shows its answer after the
 * question, up to the next question's bell, ANSWER_SHOWN_FOR at most, and
 * never into the next question.
 */
export function revealEnd(end: number, nextStart: number | null): number {
  const most = end + ANSWER_SHOWN_FOR;
  if (nextStart === null) return most;
  return Math.min(most, Math.max(nextStart - BELL_BEFORE, Math.min(end + 1, nextStart)));
}

/** Questions a day: about five minutes. */
export const LISTENING_PER_DAY = 3;

export const MAX_LISTENING_TITLE = 200;
export const MAX_TRANSCRIPT = 4000;
export const MAX_QUESTIONS = 60;

/** A question as the file gives it. Times are seconds into the video. */
export interface ListeningQuestionInput {
  part: ListeningPart;
  /** Its number in its part (1番, 2番…). */
  number: number;
  /** Where its number is said. */
  start: number;
  /** Where the question ends, before the video shows the answer. */
  end: number;
  /** How many answers to pick from: 4 in parts 1 and 2, 3 in parts 3 and 4. */
  options: number;
  /** The right answer (1-based), when known; else you tell it from the video once. */
  answer: number | null;
  /** What was said, a line per speaker turn, shown after you answer. */
  transcript: string;
  /** What decides the answer and why the others are traps, when the file has them. */
  notes?: ListeningNotes | null;
  /** Words of the question worth learning, to add to a list after you answer. */
  words?: ListeningWord[];
}

/** A question's word: as the dictionary has it (shared/fileWords.ts). */
export type ListeningWord = Pick<FileWord, 'word' | 'reading'>;
/** A question's word, and where you have it, when you have it. */
export type ListeningWordShown = FileWordShown;

/** The list new words go to unless you choose another (Mikita, 29 Dec). */
export const LISTENING_LIST = 'Listening';
export { haveWord, MAX_WORDS };

/**
 * The ways a wrong answer catches you: every answer is said in the talk, and
 * the right one is what's left at the end (or worked out from what's said).
 */
export const TRAP_KINDS = {
  rejected: 'Turned down',
  changed: 'Changed later',
  otherPerson: 'Someone else’s',
  otherTime: 'Another time or place',
  notAsked: 'Said, but not what’s asked',
  wrongForm: 'Wrong kind of reply',
  soundsAlike: 'Sounds alike',
} as const;
export type TrapKind = keyof typeof TRAP_KINDS;
export const isTrapKind = (v: unknown): v is TrapKind => typeof v === 'string' && Object.hasOwn(TRAP_KINDS, v);

export interface ListeningTrap {
  kind: TrapKind;
  /** The words that set it, as said. */
  text: string;
  /** The answer it is, when the answers are said aloud (parts 3 and 4). */
  option?: number;
}

export interface ListeningNotes {
  /** The sentence that decides the answer, where it's said (seconds into the video, when known), and why, in English. */
  key: { text: string; start?: number; end?: number; why: string };
  traps: ListeningTrap[];
}

export const MAX_NOTE = 300;
/** How far outside its question a key sentence's times may lie, in seconds. */
const KEY_SLACK = 5;
/** "Slower": three quarters of the speed. */
export const SLOWER = 0.75;
export const MAX_TRAPS = 6;

export interface ListeningTestInput {
  level: ListeningLevel;
  title: string;
  /** The YouTube video's id (the v= of its address). */
  videoId: string;
  questions: ListeningQuestionInput[];
}

/** A test as the Listening tab lists it. */
export interface ListeningTestSummary {
  id: number;
  level: ListeningLevel;
  title: string;
  videoId: string;
  questions: number;
  answered: number;
  right: number;
}

/** A question to listen to: no answer or transcript until it's answered. */
export interface ListeningQuestion {
  id: number;
  testId: number;
  testTitle: string;
  level: ListeningLevel;
  videoId: string;
  part: ListeningPart;
  number: number;
  start: number;
  end: number;
  options: number;
  /** Where the next question of its test starts, or null for the last: "Show it in the video" stops before it (`revealEnd`). */
  nextStart: number | null;
  /** Your answer, when you answered it before but its right answer isn't known yet: Shiori asks for it again. */
  picked: number | null;
}

/** After you pick: the answer (null when the file doesn't know it), what was said, and its notes. */
export interface ListeningResult {
  /** Your answer as kept: the first one. */
  picked: number;
  answer: number | null;
  /** null until the answer is known. */
  correct: boolean | null;
  transcript: string;
  notes: ListeningNotes | null;
}

/** Today's listening: the questions still to do today (first any answered before whose right answer you haven't told yet), and when you answered lately (for the streak). */
export interface ListeningToday {
  questions: ListeningQuestion[];
  answeredToday: number;
  /** The level the day's questions come from, or null for every level. */
  level: ListeningLevel | null;
  /** Whether you chose it; else it's the hardest level with questions left at the day's start. */
  chosen: boolean;
  /** The levels that have tests, easiest first. */
  levels: ListeningLevel[];
  /** Questions not yet answered, at the day's level. */
  left: number;
  /** Questions not yet answered, at every level. */
  leftAll: number;
  /** Questions in every test: none means no test has been added. */
  total: number;
  /** When each answer of the last few months was given (ISO), for the streak. */
  answeredAt: string[];
  /** An exam is going on, or one is due (`ListeningExams`). */
  exam: 'going' | 'due' | null;
}

/** An exam every so many days (Mikita, 22 Dec: a whole section timed, every two weeks or so). */
export const EXAM_EVERY_DAYS = 14;

/**
 * Seconds to answer once a question has played, by part, as in the exam:
 * the talks of parts 1-2 leave longer, to look over four answers, than the
 * three short answers of parts 3-4.
 */
export const EXAM_ANSWER_TIME: Record<ListeningPart, number> = { 1: 12, 2: 12, 3: 8, 4: 8 };

/** About how long an exam takes, in minutes: each question and its time to answer. */
export function examMinutes(questions: readonly Pick<ListeningQuestion, 'part' | 'start' | 'end'>[]): number {
  const seconds = questions.reduce((sum, q) => sum + (q.end - q.start) + EXAM_ANSWER_TIME[q.part], 0);
  return Math.max(1, Math.round(seconds / 60));
}

/** A test to take as the exam: the newest of its level not heard yet. */
export interface ListeningExamTest {
  testId: number;
  level: ListeningLevel;
  title: string;
  questions: number;
  minutes: number;
}

/** An exam's score by part: right of those whose answer is known; `unknown` still to tell from the video. */
export interface ListeningExamPart {
  part: ListeningPart;
  right: number;
  known: number;
  unknown: number;
  total: number;
}

export interface ListeningExamSummary {
  id: number;
  testId: number;
  level: ListeningLevel;
  title: string;
  startedAt: string;
  finishedAt: string | null;
  parts: ListeningExamPart[];
}

/** The Listening tab's exam card: one going on, the test the next would take, when it's due, and the exams taken. */
export interface ListeningExams {
  going: ListeningExamSummary | null;
  next: ListeningExamTest | null;
  /** Days until the next exam is due: 0 when it is. */
  dueIn: number;
  taken: ListeningExamSummary[];
}

/** An exam's questions in order, with what you picked in it (`answered`; null: no answer in time). */
export interface ListeningExam extends ListeningExamSummary {
  questions: (ListeningQuestion & { answered: boolean; examPicked: number | null; answer: number | null })[];
}

/**
 * Study days until an exam is due, from when the last one finished (none
 * yet: due now): it's due all of the day that holds the moment
 * EXAM_EVERY_DAYS after it.
 */
export function examDueIn(lastFinished: string | null, dayStart: Date): number {
  if (!lastFinished) return 0;
  const due = new Date(lastFinished).getTime() + EXAM_EVERY_DAYS * 86_400_000;
  const dayEnd = dayStart.getTime() + 86_400_000;
  return Math.max(0, Math.ceil((due - dayEnd) / 86_400_000));
}

/** The video's id from an address (watch?v=, youtu.be/, /embed/) or the id itself. */
export function videoIdOf(value: string): string | null {
  const v = value.trim();
  if (/^[\w-]{11}$/.test(v)) return v;
  const m = v.match(/(?:[?&]v=|youtu\.be\/|\/embed\/|\/shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * Reads one test, checking every field. Returns the problems found as
 * sentences, so a hand-made file can be fixed.
 */
export function checkListeningTest(raw: unknown, at = 'test'): { test: ListeningTestInput | null; problems: string[] } {
  const problems: string[] = [];
  if (!raw || typeof raw !== 'object') return { test: null, problems: [`${at}: not an object`] };
  const t = raw as Record<string, unknown>;
  const level = t.level as ListeningLevel;
  if (!LISTENING_LEVELS.includes(level)) problems.push(`${at}: level must be one of ${LISTENING_LEVELS.join(', ')}`);
  const title = typeof t.title === 'string' ? t.title.trim().replace(/\s+/g, ' ') : '';
  if (!title || title.length > MAX_LISTENING_TITLE) problems.push(`${at}: title must be 1–${MAX_LISTENING_TITLE} characters`);
  const videoId = typeof t.videoId === 'string' ? videoIdOf(t.videoId) : null;
  if (!videoId) problems.push(`${at}: videoId must be a YouTube video id or address`);
  const list = Array.isArray(t.questions) ? t.questions : null;
  if (!list || list.length === 0 || list.length > MAX_QUESTIONS) problems.push(`${at}: questions must list 1–${MAX_QUESTIONS} questions`);
  const questions: ListeningQuestionInput[] = [];
  const seen = new Set<string>();
  (list ?? []).forEach((raw, i) => {
    const where = `${at}, question ${i + 1}`;
    const q = (raw ?? {}) as Record<string, unknown>;
    const part = q.part as ListeningPart;
    if (![1, 2, 3, 4].includes(part)) problems.push(`${where}: part must be 1–4`);
    if (!Number.isInteger(q.number) || (q.number as number) < 1) problems.push(`${where}: number must be 1 or more`);
    const key = `${part}:${q.number}`;
    if (seen.has(key)) problems.push(`${where}: part ${part} has question ${q.number} twice`);
    seen.add(key);
    if (!isNumber(q.start) || q.start < 0) problems.push(`${where}: start must be seconds into the video`);
    if (!isNumber(q.end) || !isNumber(q.start) || q.end <= q.start) problems.push(`${where}: end must come after start`);
    const options = q.options as number;
    if (!Number.isInteger(options) || options < 2 || options > 4) problems.push(`${where}: options must be 2–4`);
    const answer = q.answer ?? null;
    if (answer !== null && (!Number.isInteger(answer) || (answer as number) < 1 || (answer as number) > options)) problems.push(`${where}: answer must be one of the options, or null`);
    if (q.transcript !== undefined && typeof q.transcript !== 'string') problems.push(`${where}: transcript must be text`);
    const transcript = typeof q.transcript === 'string' ? q.transcript.trim() : '';
    if (transcript.length > MAX_TRANSCRIPT) problems.push(`${where}: transcript can be at most ${MAX_TRANSCRIPT} characters`);
    const notes = checkNotes(q.notes, { part, start: q.start as number, end: q.end as number, options, answer: answer as number | null }, where, problems);
    const words = checkWords(q.words, where, problems);
    questions.push({ part, number: q.number as number, start: q.start as number, end: q.end as number, options, answer: answer as number | null, transcript, notes, words });
  });
  if (problems.length) return { test: null, problems };
  questions.sort((a, b) => a.part - b.part || a.number - b.number);
  return { test: { level, title, videoId: videoId!, questions }, problems };
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= MAX_NOTE;

/**
 * A question's notes, checked (null when it has none); problems are added to
 * `problems`. The key's times lie within the question; a trap names its
 * answer in parts 3-4 (said aloud), a wrong one, once, and none in 1-2.
 */
function checkNotes(raw: unknown, q: { part: ListeningPart; start: number; end: number; options: number; answer: number | null }, where: string, problems: string[]): ListeningNotes | null {
  if (raw === undefined || raw === null) return null;
  const at = `${where}: notes`;
  if (typeof raw !== 'object') {
    problems.push(`${at}: must be an object with key and traps`);
    return null;
  }
  const n = raw as { key?: Record<string, unknown>; traps?: unknown };
  const key = n.key;
  if (!key || typeof key !== 'object' || !isText(key.text) || !isText(key.why)) {
    problems.push(`${at}: key must have text and why, each 1–${MAX_NOTE} characters`);
    return null;
  }
  const timed = key.start !== undefined || key.end !== undefined;
  if (timed && !(isNumber(key.start) && isNumber(key.end) && key.start >= q.start - KEY_SLACK && key.end > key.start && key.end <= q.end + KEY_SLACK))
    problems.push(`${at}: key start and end must be seconds within the question, end after start`);
  if (n.traps !== undefined && !Array.isArray(n.traps)) {
    problems.push(`${at}: traps must be a list`);
    return null;
  }
  const traps = (n.traps ?? []) as Record<string, unknown>[];
  if (traps.length > MAX_TRAPS) {
    problems.push(`${at}: traps can list at most ${MAX_TRAPS}`);
    return null;
  }
  const spoken = q.part >= 3;
  const checked: ListeningTrap[] = [];
  traps.forEach((t, i) => {
    const option = t?.option;
    const trap = `${at}: trap ${i + 1}`;
    if (!isTrapKind(t?.kind)) problems.push(`${trap} kind must be one of ${Object.keys(TRAP_KINDS).join(', ')}`);
    else if (!isText(t.text)) problems.push(`${trap} text must be 1–${MAX_NOTE} characters`);
    else if (!spoken && option !== undefined) problems.push(`${trap} can't name an answer: in parts 1 and 2 the answers are pictures`);
    else if (spoken && (!Number.isInteger(option) || (option as number) < 1 || (option as number) > q.options)) problems.push(`${trap} option must be one of the answers`);
    else if (spoken && option === q.answer) problems.push(`${trap} option is the right answer`);
    else if (spoken && checked.some((c) => c.option === option)) problems.push(`${trap} option is named twice`);
    else checked.push({ kind: t.kind as TrapKind, text: (t.text as string).trim(), ...(spoken ? { option: option as number } : {}) });
  });
  return {
    key: { text: (key.text as string).trim(), why: (key.why as string).trim(), ...(timed ? { start: key.start as number, end: key.end as number } : {}) },
    traps: checked,
  };
}

/** A file of tests: one test, a list of them, or { tests: [...] }. */
export function parseListeningFile(text: string): { tests: ListeningTestInput[]; problems: string[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { tests: [], problems: ['the file is not JSON'] };
  }
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { tests?: unknown }).tests) ? (raw as { tests: unknown[] }).tests : [raw];
  if (list.length === 0) return { tests: [], problems: ['the file has no tests'] };
  const tests: ListeningTestInput[] = [];
  const problems: string[] = [];
  list.forEach((t, i) => {
    const r = checkListeningTest(t, list.length > 1 ? `test ${i + 1}` : 'test');
    if (r.test) tests.push(r.test);
    problems.push(...r.problems);
  });
  return { tests: problems.length ? [] : tests, problems };
}

/** The study day (from 4 am, as review's: `studyDay`) a moment falls in, as "2026-12-23" in local time. */
export function studyDayKey(at: Date): string {
  const d = studyDay(at).start;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Days in a row with the day's questions done (`perDay` or more answered),
 * up to today. Today counts once it's done; until then the streak is the
 * days before it, so it isn't lost in the morning. Only the answers loaded
 * count (the last 120 days, `today` in worker/listening.ts), and deleting a
 * test takes its answers out of the days they were given.
 */
export function listeningStreak(answeredAt: readonly string[], now: Date, perDay = LISTENING_PER_DAY): number {
  const perDayCount = new Map<string, number>();
  for (const at of answeredAt) {
    const key = studyDayKey(new Date(at));
    perDayCount.set(key, (perDayCount.get(key) ?? 0) + 1);
  }
  const done = (day: Date) => (perDayCount.get(studyDayKey(day)) ?? 0) >= perDay;
  // Noon of each study day, going back a day at a time.
  const day = studyDay(now).start;
  day.setHours(12, 0, 0, 0);
  if (!done(day)) day.setDate(day.getDate() - 1);
  let streak = 0;
  while (done(day)) {
    streak++;
    day.setDate(day.getDate() - 1);
  }
  return streak;
}

/** "1:47", for times in a video. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Whether a question's notes explain its answer: drafted for another one
 * (you put the answer right from the video), a trap would name it.
 */
export const notesFit = (notes: ListeningNotes, answer: number) => !notes.traps.some((t) => t.option === answer);

/**
 * The trap a wrong answer fell into: in parts 3-4 the picked answer's own
 * trap; in 1-2, where the answers are pictures, the question's first trap
 * (its main one). null when the notes don't say or don't fit the answer.
 */
export function trapOf(q: { part: ListeningPart; answer: number; picked: number; notes: ListeningNotes | null }): TrapKind | null {
  if (q.picked === q.answer || !q.notes || !notesFit(q.notes, q.answer)) return null;
  const trap = q.part >= 3 ? q.notes.traps.find((t) => t.option === q.picked) : q.notes.traps[0];
  return trap?.kind ?? null;
}

/** "What catches you": your first answers by part, and the traps your wrong ones fell into. */
export interface ListeningStats {
  /** Answers whose right answer is known. */
  answered: number;
  parts: { part: ListeningPart; answered: number; right: number }[];
  /** Most often first; `left`: questions with that trap not yet answered, for a practice round. */
  traps: { kind: TrapKind; count: number; left: number }[];
}

/** Answers before the numbers say much: about ten days at three a day. */
export const STATS_FROM = 30;

/** The stats from your answers (whose right answer is known) and the questions left per trap. */
export function listeningStats(
  answers: readonly { part: ListeningPart; answer: number; picked: number; notes: ListeningNotes | null }[],
  leftByTrap: Partial<Record<TrapKind, number>>,
): ListeningStats {
  const parts = ([1, 2, 3, 4] as const)
    .map((part) => {
      const of = answers.filter((a) => a.part === part);
      return { part, answered: of.length, right: of.filter((a) => a.picked === a.answer).length };
    })
    .filter((p) => p.answered > 0);
  const counts = new Map<TrapKind, number>();
  for (const a of answers) {
    const kind = trapOf(a);
    if (kind) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const traps = [...counts]
    .map(([kind, count]) => ({ kind, count, left: leftByTrap[kind] ?? 0 }))
    .sort((a, b) => b.count - a.count || Object.keys(TRAP_KINDS).indexOf(a.kind) - Object.keys(TRAP_KINDS).indexOf(b.kind));
  return { answered: answers.length, parts, traps };
}
