// JLPT-style listening (Mikita, 22 Dec 2026: listening is his weakest skill;
// N5 passed, N4 not yet). Practice tests from YouTube are played a question
// at a time, once, as in the exam: pick an answer, then see the answer and
// read what was said. A few questions a day keep a habit going, so the next
// N4 isn't a gamble.
//
// The tests come in as a file (one test or several, JSON) made from a
// video's captions and checked by hand: the repository is public, so no
// transcripts are kept in it.

import { studyDay } from './study.ts';

/** The four parts (問題) of a JLPT N5 or N4 listening section. */
export const LISTENING_PARTS: Record<ListeningPart, { ja: string; en: string; hint: string }> = {
  1: { ja: '課題理解', en: 'Task', hint: 'Listen to the question, then the talk. Pick what the person will do.' },
  2: { ja: 'ポイント理解', en: 'Key point', hint: 'Listen to the question, then the talk. Pick the detail it asks for.' },
  3: { ja: '発話表現', en: 'What do you say', hint: 'Look at the picture. Pick what the person with the arrow says.' },
  4: { ja: '即時応答', en: 'Quick reply', hint: 'No picture. Pick the best reply.' },
};
export type ListeningPart = 1 | 2 | 3 | 4;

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
}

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
    const notes = checkNotes(q.notes, options, where, problems);
    questions.push({ part, number: q.number as number, start: q.start as number, end: q.end as number, options, answer: answer as number | null, transcript, notes });
  });
  if (problems.length) return { test: null, problems };
  questions.sort((a, b) => a.part - b.part || a.number - b.number);
  return { test: { level, title, videoId: videoId!, questions }, problems };
}

const isText = (v: unknown, most = MAX_NOTE): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= most;

/** A question's notes, checked (null when it has none); problems are added to `problems`. */
function checkNotes(raw: unknown, options: number, where: string, problems: string[]): ListeningNotes | null {
  if (raw === undefined || raw === null) return null;
  const n = raw as { key?: Record<string, unknown>; traps?: unknown };
  const key = n.key;
  const at = `${where}: notes`;
  if (!key || typeof key !== 'object' || !isText(key.text) || !isText(key.why)) {
    problems.push(`${at}: key must have text and why, each 1–${MAX_NOTE} characters`);
    return null;
  }
  const timed = key.start !== undefined || key.end !== undefined;
  if (timed && !(isNumber(key.start) && isNumber(key.end) && key.start >= 0 && key.end > key.start)) problems.push(`${at}: key start and end must be seconds, end after start`);
  const traps = Array.isArray(n.traps) ? n.traps : n.traps === undefined ? [] : null;
  if (!traps || traps.length > MAX_TRAPS) {
    problems.push(`${at}: traps must list at most ${MAX_TRAPS}`);
    return null;
  }
  const checked: ListeningTrap[] = [];
  traps.forEach((t: Record<string, unknown>, i) => {
    const kind = t?.kind as TrapKind;
    if (!(kind in TRAP_KINDS)) problems.push(`${at}: trap ${i + 1} kind must be one of ${Object.keys(TRAP_KINDS).join(', ')}`);
    else if (!isText(t.text)) problems.push(`${at}: trap ${i + 1} text must be 1–${MAX_NOTE} characters`);
    else if (t.option !== undefined && (!Number.isInteger(t.option) || (t.option as number) < 1 || (t.option as number) > options)) problems.push(`${at}: trap ${i + 1} option must be one of the answers`);
    else checked.push({ kind, text: (t.text as string).trim(), ...(t.option !== undefined ? { option: t.option as number } : {}) });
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
