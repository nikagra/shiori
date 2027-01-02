// Typed client for the Shiori API.

import { parseBackup, type Backup, type NightlyStatus } from '../shared/backup';
import type { Pair, PairInput, PairRef, PairSetDetail, PairSetSummary } from '../shared/pairs';
import type { FuriganaPrefs, Ruby } from '../shared/furigana';
import type { DictEntry, Inflection } from '../shared/dictionary';
import type { WordPart } from '../shared/wordParts';
import type { KanjiEntry } from '../shared/kanjiEntry';
import type { KanjiTestData, KanjiTestPlan, KanjiTestSettings } from '../shared/kanjiTest';
import type { BatchData, CourseSummary, LessonRef, LessonSummary } from '../shared/kanjiCourse';
import type { KanjiReviewInfo, KanjiReviewQueue } from '../shared/kanjiReview';
import type { PairReviewCount, PairReviewQueue } from '../shared/pairReview';
import type { PairPracticeResult } from '../shared/pairTest';
import type { Chapter, ChapterInput, ChapterSummary } from '../shared/reading';
import type { NewsState } from '../shared/news';
import type { GrammarState, GrammarStates } from '../shared/grammar';
import type { ListeningExam, ListeningExams, ListeningLevel, ListeningResult, ListeningStats, ListeningTestInput, ListeningTestSummary, ListeningToday, ListeningWordShown, TrapKind } from '../shared/listening';
import type { GradeIntervals, StudyPrefs } from '../shared/study';

export type Direction = 'jp_en' | 'en_jp';
export type { WordState as WordStatus } from '../shared/wordSearch';
export type { WordPart } from '../shared/wordParts';
import type { WordState as WordStatus } from '../shared/wordSearch';
export type PageStage = 'ordered' | 'shuffled' | 'graduated';

export interface Word {
  id: number;
  kana: string;
  kanji: string | null;
  senses: string[];
  coreMeaning: string;
  pos: string | null;
  sourceList: string | null;
  listId: number | null;
  mastery: number | null;
  status: WordStatus;
  /** The JMdict entry it's linked to (worker/db.ts Word). */
  dictSeq: number | null;
  dict: 'linked' | 'none' | 'unchecked';
  furigana: Ruby[] | null;
  usuallyKana: boolean;
  /** When it became a leech: out of review until you act on it. */
  leechAt: string | null;
  /** Your own memory hook, shown with the answer. */
  hook: string | null;
}

/** A word as its list shows it (worker/words.ts ListWord). */
export interface ListWord extends Word {
  /** Every list it's in (listId is the one that paces it). */
  lists: number[];
  /** The lists it can't be taken out of: its only one, or its unfinished page's. */
  fixedLists: number[];
  page: { id: number; number: number; stage: PageStage } | null;
  nextDue: string | null;
  lapses: number;
  reviews: number;
  hasCards: boolean;
  canCheckAgain: boolean;
}

export interface WordChanges {
  kana?: string;
  kanji?: string | null;
  coreMeaning?: string;
  hook?: string | null;
}

export interface Stats {
  reviewsDue: number;
  toCheck: number;
  inbox: number;
  pagesInProgress: number;
  learned: number;
  /** Words on pages started today, and the limit set in Settings. */
  newWordsToday: number;
  newWordsPerDay: number;
  /** Leeches waiting for a new approach, by list. */
  leeches: { listId: number; listName: string; count: number }[];
}

export interface PageSummary {
  id: number;
  number: number;
  stage: PageStage;
  wordCount: number;
  createdAt: string;
  listId: number | null;
  listName: string | null;
}

export interface ListSummary {
  id: number;
  name: string;
  weight: number;
  pagesPerWeek: number | null;
  paused: boolean;
  focusUntil: string | null;
  focused: boolean;
  archived: boolean;
  /** relearn: of the words waiting, leeches put back for a new page (they go first). */
  counts: { toCheck: number; inbox: number; relearn: number; onPage: number; learned: number; ignored: number };
  pagesThisWeek: number;
  newToday: number;
  /** "New page" without a list picks this one. */
  next: boolean;
}

export interface ListChanges {
  name?: string;
  weight?: number;
  pagesPerWeek?: number | null;
  paused?: boolean;
  focusUntil?: string | null;
  archived?: boolean;
}

export interface PageDetail extends PageSummary {
  /** misses: drill misses by step and direction (worker/pages.ts DrillMisses). */
  words: (Word & { position: number; misses: { step1: Record<Direction, number>; step2: Record<Direction, number> } })[];
}

/** A word missed (today, or lately), on its learned page (worker/review.ts MissedWord). */
export interface MissedWord {
  wordId: number;
  pageId: number;
}

export interface QueueItem {
  cardId: number;
  direction: Direction;
  state: number;
  due: string;
  word: Word;
  page: { id: number; number: number; position: number } | null;
  intervals: GradeIntervals;
}

export interface DictStatus {
  version: string | null;
  chunks: number;
  loaded: number;
  complete: boolean;
  words: { linked: number; none: number; unchecked: number };
}

/** One of your words linked to a search result. */
export interface MyEntryWord {
  id: number;
  dictSeq: number;
  kana: string;
  kanji: string | null;
  status: WordStatus;
  listId: number | null;
  listName: string | null;
}

export interface DictSearchResult {
  entries: DictEntry[];
  /** Results found as the dictionary form of what you typed (食べた: 食べる). */
  inflections: Inflection[];
  mine: MyEntryWord[];
}

/** One of your words written with a kanji (worker/kanjiPages.ts KanjiWord). */
export interface KanjiWord extends Word {
  listName: string | null;
}

/** A kanji's page: the kanji (null while the kanji aren't loaded), your words with it, your hook, and dictionary words starting with it. */
export interface KanjiPageData {
  literal: string;
  kanji: KanjiEntry | null;
  words: KanjiWord[];
  hook: string | null;
  dictWords: DictEntry[];
  /** Your words linked to those dictionary words. */
  mine: MyEntryWord[];
  /** The kanji's parts that have kanji pages of their own. */
  partPages: string[];
  /** The kanji lessons it's taught in, one per course at most. */
  lessons: LessonRef[];
  /** Its review: the readings asked and when each side comes back (null while the kanji aren't loaded). */
  review: KanjiReviewInfo | null;
}

/** A kanji lesson with its words (worker/kanjiCourses.ts LessonDetail). */
export interface LessonDetail extends LessonSummary {
  courseId: number;
  courseName: string;
  listId: number | null;
  listName: string | null;
  wordList: KanjiWord[];
  /** Its kanji that are introduced, in lesson order. */
  introducedKanji: string;
}

/** A word's kanji lessons: the ones it's in, and the ones whose kanji it's written with. */
export interface WordLessons {
  linked: LessonRef[];
  options: LessonRef[];
}

export interface LessonProposals {
  proposals: { word: Word; lesson: LessonRef }[];
  skipped: Word[];
}

export interface ImportResult {
  format: 'basic' | 'custom';
  added: number;
  /** Words you had in other lists, now in this one too. */
  joined: number;
  duplicates: number;
  issues: { line: number; text: string; reason: string }[];
  /** After an import into a kanji lesson: how many words were linked, and the ones left out (none of the course's kanji). */
  lesson?: { linked: number; skipped: string[] };
}

export class ApiError extends Error {
  constructor(
    message: string,
    /** The HTTP status, when it's known. */
    readonly status: number | null = null,
  ) {
    super(message);
  }

  /** The server turned the request down (a 4xx): sending it again won't help. */
  get refused() {
    return this.status !== null && this.status >= 400 && this.status < 500;
  }
}

/** How long a request may take before it gives up, so a stalled one doesn't look like a frozen app. */
export const REQUEST_TIMEOUT_MS = 15_000;

async function call<T>(method: string, path: string, body?: unknown, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    let res: Response;
    try {
      res = await fetch(`/api${path}`, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: abort.signal,
      });
    } catch {
      throw new ApiError(abort.signal.aborted ? `the server didn't answer in ${timeoutMs / 1000} seconds` : 'the server could not be reached');
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (abort.signal.aborted) throw new ApiError(`the server didn't answer in ${timeoutMs / 1000} seconds`);
    if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export { studyDay } from '../shared/study';
import { studyDay } from '../shared/study';

const dayQuery = () => {
  const { start, end } = studyDay();
  return `dayStart=${encodeURIComponent(start.toISOString())}&dayEnd=${encodeURIComponent(end.toISOString())}`;
};

export const api = {
  stats: () => call<Stats>('GET', `/stats?${dayQuery()}`),
  // A big import runs in many batches on the server: give it longer.
  importText: (text: string, listId: number, lessonId?: number) => call<ImportResult>('POST', '/import', { text, listId, lessonId }, 120_000),
  /** listId null: all lists, in priority order. */
  triage: (listId: number | null) => call<{ words: Word[]; remaining: number }>('GET', listId === null ? '/triage' : `/triage?list=${listId}`),
  triageAnswer: (id: number, result: 'known' | 'unknown' | 'ignore') => call<{ ok: true }>('POST', `/triage/${id}`, { result }),
  listWords: (listId: number) => call<ListWord[]>('GET', `/lists/${listId}/words`),
  word: (id: number) => call<ListWord>('GET', `/words/${id}`),
  updateWord: (id: number, changes: WordChanges) => call<ListWord>('PATCH', `/words/${id}`, changes),
  /** Puts a word in a list, or takes it out. */
  setWordList: (wordId: number, listId: number, member: boolean) => call<ListWord>('PUT', `/words/${wordId}/lists`, { listId, member }),
  /** Links a word to a dictionary entry, or (null) says none fits. */
  linkEntry: (id: number, dictSeq: number | null) => call<ListWord>('PATCH', `/words/${id}`, { dictSeq }),
  dictStatus: () => call<DictStatus>('GET', '/dict/status'),
  dictSearch: (q: string) => call<DictSearchResult>('GET', `/dict/search?q=${encodeURIComponent(q)}`),
  /** An entry, and your words linked to it. */
  dictEntry: (seq: number) => call<{ entry: DictEntry; mine: MyEntryWord[] }>('GET', `/dict/entries/${seq}`),
  wordParts: (written: string) => call<WordPart[]>('GET', `/dict/parts?w=${encodeURIComponent(written)}`),
  /** The kanji entries for the kanji in `text`, in order. */
  kanjiIn: (text: string) => call<KanjiEntry[]>('GET', `/kanji?c=${encodeURIComponent(text)}`),
  kanjiByReading: (reading: string) => call<{ total: number; kanji: KanjiEntry[] }>('GET', `/kanji-by-reading?r=${encodeURIComponent(reading)}`),
  kanjiPage: (literal: string) => call<KanjiPageData>('GET', `/kanji/${encodeURIComponent(literal)}`),
  setKanjiHook: (literal: string, hook: string | null) => call<{ hook: string | null }>('PUT', `/kanji/${encodeURIComponent(literal)}/hook`, { hook }),
  kanjiCourses: () => call<CourseSummary[]>('GET', '/kanji-courses'),
  createKanjiCourse: (course: { name: string; listId: number | null }) => call<{ id: number }>('POST', '/kanji-courses', course),
  updateKanjiCourse: (id: number, changes: { name?: string; listId?: number | null }) => call<{ ok: true }>('PUT', `/kanji-courses/${id}`, changes),
  deleteKanjiCourse: (id: number) => call<{ ok: true }>('DELETE', `/kanji-courses/${id}`),
  createKanjiLesson: (courseId: number, lesson: { label: string; title: string; group: string }) => call<{ id: number }>('POST', `/kanji-courses/${courseId}/lessons`, lesson),
  lessonProposals: (courseId: number, listId: number) => call<LessonProposals>('GET', `/kanji-courses/${courseId}/proposals?list=${listId}`),
  kanjiLesson: (id: number) => call<LessonDetail>('GET', `/kanji-lessons/${id}`),
  /** With `kanji`, send `was`: the kanji as you last saw them (a change from elsewhere since then is refused, not lost). */
  updateKanjiLesson: (id: number, changes: { label?: string; title?: string; group?: string; kanji?: string; was?: string }) => call<{ ok: true }>('PUT', `/kanji-lessons/${id}`, changes),
  deleteKanjiLesson: (id: number) => call<{ ok: true }>('DELETE', `/kanji-lessons/${id}`),
  linkLessonWords: (links: { lessonId: number; wordId: number }[]) => call<{ linked: number }>('POST', '/kanji-lessons/links', { links }),
  unlinkLessonWords: (links: { lessonId: number; wordId: number }[]) => call<{ unlinked: number }>('POST', '/kanji-lessons/links/remove', { links }),
  unlinkLessonWord: (lessonId: number, wordId: number) => call<{ ok: true }>('DELETE', `/kanji-lessons/${lessonId}/words/${wordId}`),
  wordLessons: (wordId: number) => call<WordLessons>('GET', `/words/${wordId}/kanji-lessons`),
  /** Links a word to a lesson, or takes it out; its other lessons stay. */
  setWordLesson: (wordId: number, lessonId: number, linked: boolean) => call<WordLessons>('PUT', `/words/${wordId}/kanji-lessons`, { lessonId, linked }),
  /** A lesson's batch to learn (1-based). */
  kanjiBatch: (lessonId: number, number: number) => call<BatchData>('GET', `/kanji-lessons/${lessonId}/batches/${number}`),
  /** Marks kanji introduced (a batch's check passed, or "I know these"), or not yet. */
  setKanjiIntroduced: (kanji: string[], introduced: boolean) => call<{ ok: true }>('PUT', '/kanji/introduced', { kanji, introduced }),
  /** A reading asked in review (true) or not (false) whatever your words use, or back to following them (null). */
  setKanjiReading: (literal: string, reading: string, asked: boolean | null) =>
    call<KanjiReviewInfo>('PUT', `/kanji/${encodeURIComponent(literal)}/readings`, { reading, asked }),
  kanjiReview: () => call<KanjiReviewQueue>('GET', `/kanji-review?${dayQuery()}`),
  /** Kanji due today, and how many are introduced (in review at all). */
  kanjiReviewCount: () => call<{ due: number; introduced: number }>('GET', `/kanji-review/count?${dayQuery()}`),
  /** Grades one side of a kanji. `due`: as shown, so a retried answer that already got through isn't counted twice. */
  submitKanjiReview: (cardId: number, body: { rating: number; hintUsed?: boolean; answer?: string; correct?: boolean; durationMs: number; due: string }) =>
    call<{ due: string; rating: number }>('POST', `/kanji-review/${cardId}`, body),
  kanjiTest: () => call<KanjiTestData>('GET', '/kanji-test'),
  /** Every planned kanji test, the dated ones first by date. */
  kanjiTests: () => call<KanjiTestPlan[]>('GET', '/kanji-tests'),
  createKanjiTest: (test: Omit<KanjiTestPlan, 'id'>) => call<KanjiTestPlan>('POST', '/kanji-tests', test),
  updateKanjiTest: (id: number, changes: Partial<Pick<KanjiTestPlan, 'name' | 'date' | 'lessons'>>) => call<KanjiTestPlan>('PUT', `/kanji-tests/${id}`, changes),
  deleteKanjiTest: (id: number) => call<{ ok: true }>('DELETE', `/kanji-tests/${id}`),
  setKanjiTestSettings: (changes: Partial<KanjiTestSettings>) => call<KanjiTestSettings>('PUT', '/kanji-test/settings', changes),
  setKanjiLater: (kanji: string[], later: boolean) => call<{ later: string[] }>('PUT', '/kanji-test/later', { kanji, later }),
  kanjiAnswer: (question: string, right: boolean) => call<{ ok: true }>('POST', '/kanji-test/answer', { question, right }),
  /** Looks up the next batch of your words with no entry yet. */
  dictLookUp: () => call<{ looked: number; matched: number; remaining: number }>('POST', '/dict/look-up'),
  addFromDict: (listId: number, word: { dictSeq: number; kanji: string | null; kana: string; coreMeaning?: string }) =>
    call<ListWord>('POST', `/lists/${listId}/words`, word),
  setAside: (id: number) => call<ListWord>('POST', `/words/${id}/set-aside`),
  bringBack: (id: number) => call<ListWord>('POST', `/words/${id}/bring-back`),
  checkAgain: (id: number) => call<ListWord>('POST', `/words/${id}/check-again`),
  /** Relearn on your next page: back to waiting, first in its list. */
  relearn: (id: number) => call<ListWord>('POST', `/words/${id}/relearn`),
  /** A leech back into review as it is. */
  deleteWord: (id: number) => call<{ ok: true }>('DELETE', `/words/${id}`),
  pages: () => call<PageSummary[]>('GET', '/pages'),
  page: (id: number) => call<PageDetail>('GET', `/pages/${id}`),
  missedLately: () => call<MissedWord[]>('GET', '/practise/lately'),
  /** Words missed in review today, on learned pages, for "Practise today's misses" (worker/review.ts missedToday). */
  missedToday: () => call<MissedWord[]>('GET', `/practise/missed?${dayQuery()}`),
  /** listId null lets the server pick the list furthest behind its pace. */
  createPage: (size: number, listId: number | null) => call<PageDetail>('POST', '/pages', { size, listId }),
  /** A page of the words you picked, in that order. */
  createPickedPage: (size: number, listId: number, wordIds: number[]) => call<PageDetail>('POST', '/pages', { size, listId, wordIds }),
  /** Swaps, takes off (replacement null) or adds (wordId null) one word of a page in step 1. */
  changePageWord: (id: number, change: { wordId: number | null; replacement: number | 'next' | null; setAside?: boolean }) =>
    call<PageDetail>('POST', `/pages/${id}/words`, change),
  deletePage: (id: number) => call<{ ok: true }>('DELETE', `/pages/${id}`),
  lists: () => call<ListSummary[]>('GET', `/lists?${dayQuery()}`),
  createList: (name: string) => call<{ id: number; name: string }>('POST', '/lists', { name }),
  updateList: (id: number, changes: ListChanges) => call<{ ok: true }>('PATCH', `/lists/${id}`, changes),
  mergeList: (id: number, into: number) => call<{ ok: true }>('POST', `/lists/${id}/merge`, { into }),
  deleteList: (id: number) => call<{ ok: true }>('DELETE', `/lists/${id}`),
  completeStage: (id: number, stage: 'ordered' | 'shuffled', misses: { wordId: number; direction: Direction; misses: number }[] = []) =>
    call<PageDetail>('POST', `/pages/${id}/complete`, { stage, nextDayStart: studyDay().end.toISOString(), misses }),
  reviewQueue: () => call<{ items: QueueItem[]; total: number }>('GET', `/review?${dayQuery()}`),
  study: () => call<StudyPrefs>('GET', '/study'),
  /** Changes only the settings sent. */
  setStudy: (prefs: Partial<StudyPrefs>) => call<StudyPrefs>('PUT', '/study', prefs),
  furigana: () => call<{ prefs: FuriganaPrefs; stored: boolean }>('GET', '/furigana'),
  setFurigana: (prefs: FuriganaPrefs) => call<{ prefs: FuriganaPrefs; stored: boolean }>('PUT', '/furigana', prefs),
  furiganaHint: (wordId: number, kanji: string) =>
    call<{ prefs: FuriganaPrefs; movedToLearning: string }>('POST', '/furigana/hint', { wordId, kanji }),
  nightlyBackups: () => call<NightlyStatus>('GET', '/backup/nightly'),
  /** Fetched and checked here, so an error page is never saved as a backup. */
  backup: async (): Promise<{ backup: Backup; text: string }> => {
    let res: Response;
    try {
      res = await fetch('/api/backup', { cache: 'no-store' });
    } catch {
      throw new ApiError('the server could not be reached. If the app has been open a long time, reload it to sign in again.');
    }
    const text = await res.text();
    if (!res.ok) throw new ApiError(`the server answered ${res.status}`, res.status);
    return { backup: parseBackup(text), text };
  },
  /** `due`: the card's due date as it was shown, so a retried answer that already got through isn't counted twice. */
  submitReview: (cardId: number, body: { rating: number; hintUsed: boolean; answer?: string; correct?: boolean; almost?: boolean; durationMs: number; due: string }) =>
    call<{ due: string; rating: number; leech: boolean }>('POST', `/review/${cardId}`, body),
  /** After a group's check, or "I know these". */
  setPairsIntroduced: (pairs: number[], introduced: boolean) => call<{ ok: true }>('PUT', '/pairs/introduced', { pairs, introduced }),
  pairReview: () => call<PairReviewQueue>('GET', `/pair-review?${dayQuery()}`),
  /** Pairs whose last test answer was a miss. */
  pairPracticeMissed: () => call<{ missed: number[] }>('GET', '/pair-practice'),
  recordPairPractice: (results: PairPracticeResult[]) => call<{ ok: true }>('POST', '/pair-practice', { results }),
  pairReviewCount: () => call<PairReviewCount>('GET', `/pair-review/count?${dayQuery()}`),
  submitPairReview: (cardId: number, body: { rating: number; answer?: string; correct?: boolean; durationMs: number; due: string }) =>
    call<{ due: string; rating: number }>('POST', `/pair-review/${cardId}`, body),
  readingChapters: () => call<ChapterSummary[]>('GET', '/reading/chapters'),
  saveReadingChapters: (chapters: ChapterInput[]) => call<{ added: number; updated: number }>('POST', '/reading/chapters', { chapters }),
  readingChapter: (id: number) => call<Chapter>('GET', `/reading/chapters/${id}`),
  setReadingPage: (id: number, page: number, done = false) => call<ChapterSummary>('PUT', `/reading/chapters/${id}/page`, done ? { page, done } : { page }),
  deleteReadingChapter: (id: number) => call<{ ok: true }>('DELETE', `/reading/chapters/${id}`),
  news: () => call<NewsState>('GET', '/news'),
  /** A story read, a "Not now" on Today's line, or the weekly reminder on or off. */
  changeNews: (change: { read: true } | { notNow: true } | { weeklyReminder: boolean }) => call<NewsState>('POST', '/news', change),
  grammarStates: () => call<GrammarStates>('GET', '/grammar/states'),
  setGrammarState: (id: string, state: GrammarState | null) => call<GrammarStates>('PUT', `/grammar/states/${encodeURIComponent(id)}`, { state }),
  listeningTests: () => call<ListeningTestSummary[]>('GET', '/listening/tests'),
  /** Adds the tests, or updates one with the same video (your answers stay). */
  saveListeningTests: (tests: ListeningTestInput[]) => call<{ added: number; updated: number }>('POST', '/listening/tests', { tests }),
  deleteListeningTest: (id: number) => call<{ ok: true }>('DELETE', `/listening/tests/${id}`),
  /** Today's questions still to do; `more` asks for that many beyond the day's; `trap`, a practice round of questions with that trap. */
  listeningToday: (more = 0, trap: TrapKind | null = null) =>
    call<ListeningToday>('GET', `/listening/today?${dayQuery()}${more ? `&more=${more}` : ''}${trap ? `&trap=${trap}` : ''}`),
  /** "What catches you": your answers by part and by trap. */
  listeningStats: () => call<ListeningStats>('GET', '/listening/stats'),
  /** The exam card: one going on, the next, when it's due, the ones taken. */
  listeningExams: () => call<ListeningExams>('GET', `/listening/exams?${dayQuery()}`),
  startListeningExam: (testId: number) => call<ListeningExam>('POST', '/listening/exams', { testId }),
  listeningExam: (id: number) => call<ListeningExam>('GET', `/listening/exams/${id}`),
  /** What you picked for an exam's question; null when the time ran out. */
  finishListeningExam: (id: number) => call<ListeningExam>('POST', `/listening/exams/${id}/finish`),
  answerListeningExam: (id: number, questionId: number, picked: number | null) => call<{ finished: boolean }>('POST', `/listening/exams/${id}/answers`, { questionId, picked }),
  /** Your answer (the first one counts): the right one and what was said. */
  answerListening: (questionId: number, picked: number) => call<ListeningResult>('POST', `/listening/questions/${questionId}/answer`, { picked }),
  /** The level of the day's questions: one, null for every level, or 'auto' (the hardest with questions left). */
  setListeningLevel: (level: ListeningLevel | null | 'auto') => call<{ level: ListeningLevel | null | 'auto' }>('PUT', '/listening/level', { level }),
  /** A question's words, with the ones you have. */
  listeningWords: (questionId: number) => call<ListeningWordShown[]>('GET', `/listening/questions/${questionId}/words`),
  /** Moves where a question ends (seconds into the video). */
  setListeningEnd: (questionId: number, end: number) => call<{ end: number }>('PUT', `/listening/questions/${questionId}/end`, { end }),
  /** The right answer as the video shows it: once for a question whose file didn't have it, or with `fix` in place of the file's. */
  setListeningAnswer: (questionId: number, answer: number, fix = false) => call<ListeningResult>('PUT', `/listening/questions/${questionId}/answer`, fix ? { answer, fix } : { answer }),
  pairSets: () => call<PairSetSummary[]>('GET', '/pair-sets'),
  pairSet: (id: number) => call<PairSetDetail>('GET', `/pair-sets/${id}`),
  createPairSet: (name: string) => call<{ id: number }>('POST', '/pair-sets', { name }),
  renamePairSet: (id: number, name: string) => call<{ ok: true }>('PUT', `/pair-sets/${id}`, { name }),
  /** Its pairs that are in no other set go with it. */
  deletePairSet: (id: number) => call<{ pairsDeleted: number }>('DELETE', `/pair-sets/${id}`),
  pair: (id: number) => call<Pair>('GET', `/pairs/${id}`),
  createPair: (pair: PairInput) => call<Pair>('POST', '/pairs', pair),
  /** Replaces the pair with what you send: its words, hook, sentences and sets. */
  updatePair: (id: number, pair: PairInput) => call<Pair>('PUT', `/pairs/${id}`, pair),
  deletePair: (id: number) => call<{ ok: true }>('DELETE', `/pairs/${id}`),
  /** The pairs a word is in, by its dictionary entry or its spelling. */
  pairsOfWord: (w: { seq: number | null; kanji: string | null; kana: string }) =>
    call<PairRef[]>('GET', `/pairs/of-word?${new URLSearchParams({ seq: w.seq ? String(w.seq) : '', kanji: w.kanji ?? '', kana: w.kana })}`),
};

export const writtenForm = (w: Pick<Word, 'kanji' | 'kana'>) => w.kanji ?? w.kana;

/** "Godan verb - る (ます = stem+ります)/intransitive" → "Godan verb - る · intransitive" */
export const shortPos = (pos: string) => pos.replace(/\s*\(ます = [^)]*\)/g, '').replace(/\//g, ' · ');
