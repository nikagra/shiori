import { Hono } from 'hono';
import { backupFileName } from '../shared/backup';
import { parseRenshuuExport } from '../shared/renshuu';
import { Rating, type Grade } from '../shared/scheduler';
import { kanjiCharacters } from '../shared/furigana';
import { KANJI_PER_LOOKUP } from '../shared/kanjiEntry';
import { clearNightly, exportAll, nightlyStatus, saveNightly } from './backup';
import { AppError } from './db';
import { kanjiHook, kanjiParam, setKanjiHook, wordsWithKanji } from './kanjiPages';
import { recordKanjiAnswer, setKanjiIntroduced, setKanjiLater, setKanjiTestSettings } from './kanjiPractice';
import { createList, deleteList, type ListChanges, listIdByName, listLists, mergeList, updateList } from './lists';
import { type CardMisses, changePageWord, completeStage, createPage, deletePage, getPage, listPages } from './pages';
import { missedLately, missedToday, reviewQueue, stats, submitReview } from './review';
import { getFurigana, getStudy, recordFuriganaHint, setFurigana, setStudy } from './settings';
import { makeAllDue, resetAll, setLapses } from './testSupport';
import { triageAnswer, triageNext, type TriageResult } from './triage';
import { addFromDict, dictCounts, linkEntry, setWordList, wordsForEntries } from './wordDict';
import { bringBack, checkAgain, deleteWord, getListWord, importWords, listWords, relearn, setAside, updateWord, type WordChanges } from './words';
import { kanjiTestData } from './kanjiTest';
import * as courses from './kanjiCourses';
import * as tests from './kanjiTests';
import * as pairs from './pairs';
import * as listening from './listening';
import * as reading from './reading';
import { changeNews, getNews } from './news';
import { grammarStates, setGrammarState } from './grammar';
import { isTrapKind, LISTENING_PER_DAY, TRAP_KINDS } from '../shared/listening';
import { makePairsDue, missedInPractice, pairReviewCount, pairReviewQueue, recordPractice, setPairsIntroduced, submitPairReview } from './pairReview';
import { batchData } from './kanjiBatch';
import { kanjiReviewCount, kanjiReviewInfo, kanjiReviewQueue, makeKanjiDue, setKanjiReading, submitKanjiReview } from './kanjiReview';
import { dictStatus, entryBySeq, kanjiByReading, kanjiEntries, lookUpWords, searchDict, wordParts, wordsStartingWith } from './dict';

export interface Env {
  DB: D1Database;
  /** The dictionary (JMdict and KANJIDIC2), its own database: worker/dict.ts. */
  DICT: D1Database;
  /** Private bucket for the nightly copies (worker/backup.ts). */
  BACKUPS: R2Bucket;
  /** Set to "1" only by the end-to-end test server (vite.config.ts); enables the /test endpoints (reset, time travel, a nightly backup run). */
  ALLOW_TEST_ENDPOINTS?: string;
}

const app = new Hono<{ Bindings: Env }>().basePath('/api');

app.onError((err, c) => {
  if (err instanceof AppError) return c.json({ error: err.message }, err.status);
  console.error(err);
  return c.json({ error: 'internal error' }, 500);
});

function dateParam(value: string | undefined, name: string): Date {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) throw new AppError(400, `${name} must be an ISO date`);
  return d;
}

/** An FSRS grade from a request: Again, Hard, Good or Easy. */
function gradeParam(value: unknown): Grade {
  const grades: unknown[] = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy];
  if (!grades.includes(value)) throw new AppError(400, 'rating must be 1–4');
  return value as Grade;
}

function intParam(value: unknown, name: string): number {
  const n = Number(value);
  if (!Number.isInteger(n)) throw new AppError(400, `${name} must be an integer`);
  return n;
}

app.get('/stats', async (c) => {
  const start = dateParam(c.req.query('dayStart'), 'dayStart');
  const end = dateParam(c.req.query('dayEnd'), 'dayEnd');
  return c.json(await stats(c.env.DB, start, end));
});

app.post('/import', async (c) => {
  // `list` imports by list name: what the app sent before lists had ids, and
  // what the end-to-end helpers use. An unknown name is refused.
  // With `lessonId`, the words are also linked to that kanji lesson (Mikita: one Renshuu list per lesson).
  const body = await c.req.json<{ text?: string; listId?: number; list?: string; lessonId?: number }>();
  if (!body.text?.trim()) throw new AppError(400, 'the file is empty');
  const listId = body.listId !== undefined ? intParam(body.listId, 'listId') : body.list?.trim() ? await listIdByName(c.env.DB, body.list) : null;
  if (listId === null) throw new AppError(400, 'pick a list for the words');
  const lessonId = body.lessonId === undefined ? null : intParam(body.lessonId, 'lessonId');
  if (lessonId !== null) await courses.getLesson(c.env.DB, lessonId);
  const parsed = parseRenshuuExport(body.text);
  const now = new Date();
  const summary = await importWords(c.env.DB, parsed.words, listId, now);
  const lesson = lessonId === null ? null : await courses.linkImported(c.env.DB, lessonId, parsed.words, now);
  return c.json({ format: parsed.format, ...summary, issues: parsed.issues, ...(lesson && { lesson }) });
});

app.get('/triage', async (c) => {
  const list = c.req.query('list');
  return c.json(await triageNext(c.env.DB, 20, { listId: list ? intParam(list, 'list') : null, now: new Date() }));
});

app.post('/triage/:id', async (c) => {
  const { result } = await c.req.json<{ result: TriageResult }>();
  if (!['known', 'unknown', 'ignore'].includes(result)) throw new AppError(400, 'result must be known, unknown or ignore');
  await triageAnswer(c.env.DB, intParam(c.req.param('id'), 'id'), result, new Date());
  return c.json({ ok: true });
});

app.get('/words/:id', async (c) => c.json(await getListWord(c.env.DB, intParam(c.req.param('id'), 'id'))));

app.patch('/words/:id', async (c) => {
  const id = intParam(c.req.param('id'), 'id');
  const body = await c.req.json<WordChanges & { dictSeq?: unknown }>();
  const { dictSeq, ...changes } = body;
  let word = await updateWord(c.env.DB, id, changes, new Date());
  if (dictSeq !== undefined) {
    // The entry you picked for it, or null: none fits.
    const entry = dictSeq === null ? null : await entryBySeq(c.env.DICT, intParam(dictSeq, 'dictSeq'));
    if (dictSeq !== null && !entry) throw new AppError(404, 'dictionary entry not found');
    word = await linkEntry(c.env.DB, id, entry, new Date());
  } else if (word.dict === 'unchecked') {
    // A new spelling (or a word never looked up): look it up now.
    await lookUpWords(c.env.DB, c.env.DICT, id);
    word = await getListWord(c.env.DB, id);
  }
  return c.json(word);
});

app.post('/words/:id/set-aside', async (c) => c.json(await setAside(c.env.DB, intParam(c.req.param('id'), 'id'), new Date())));
app.post('/words/:id/bring-back', async (c) => c.json(await bringBack(c.env.DB, intParam(c.req.param('id'), 'id'), new Date())));
app.post('/words/:id/relearn', async (c) => c.json(await relearn(c.env.DB, intParam(c.req.param('id'), 'id'), new Date())));
app.post('/words/:id/check-again', async (c) => c.json(await checkAgain(c.env.DB, intParam(c.req.param('id'), 'id'), new Date())));

app.delete('/words/:id', async (c) => {
  await deleteWord(c.env.DB, intParam(c.req.param('id'), 'id'));
  return c.json({ ok: true });
});

app.get('/pages', async (c) => c.json(await listPages(c.env.DB)));

app.post('/pages', async (c) => {
  const { size, listId, wordIds } = await c.req.json<{ size: number; listId?: number | null; wordIds?: unknown }>();
  const list = listId === undefined || listId === null ? null : intParam(listId, 'listId');
  if (wordIds !== undefined && !Array.isArray(wordIds)) throw new AppError(400, 'wordIds must be a list of word ids');
  const picked = wordIds?.map((id) => intParam(id, 'wordIds'));
  return c.json(await createPage(c.env.DB, intParam(size, 'size'), list, new Date(), picked), 201);
});

app.get('/pages/:id', async (c) => c.json(await getPage(c.env.DB, intParam(c.req.param('id'), 'id'))));

// Swap, take off or add one word of a page still in step 1.
app.post('/pages/:id/words', async (c) => {
  const body = await c.req.json<{ wordId?: unknown; replacement?: unknown; setAside?: unknown }>();
  const wordId = body.wordId === undefined || body.wordId === null ? null : intParam(body.wordId, 'wordId');
  const replacement = body.replacement === 'next' ? 'next' : body.replacement === undefined || body.replacement === null ? null : intParam(body.replacement, 'replacement');
  return c.json(await changePageWord(c.env.DB, intParam(c.req.param('id'), 'id'), { wordId, replacement, setAside: body.setAside === true }, new Date()));
});

app.delete('/pages/:id', async (c) => {
  await deletePage(c.env.DB, intParam(c.req.param('id'), 'id'), new Date());
  return c.json({ ok: true });
});

app.post('/pages/:id/complete', async (c) => {
  const body = await c.req.json<{ stage: 'ordered' | 'shuffled'; nextDayStart: string; misses?: unknown }>();
  if (body.stage !== 'ordered' && body.stage !== 'shuffled') throw new AppError(400, 'stage must be ordered or shuffled');
  const nextDay = dateParam(body.nextDayStart, 'nextDayStart');
  if (body.misses !== undefined && !Array.isArray(body.misses)) throw new AppError(400, 'misses must be a list');
  const misses = ((body.misses ?? []) as { wordId?: unknown; direction?: unknown; misses?: unknown }[]).map((m) => ({
    wordId: intParam(m?.wordId, 'wordId'),
    direction: m?.direction as CardMisses['direction'],
    misses: m?.misses as number,
  }));
  return c.json(await completeStage(c.env.DB, intParam(c.req.param('id'), 'id'), body.stage, nextDay, new Date(), misses));
});

app.get('/practise/missed', async (c) => c.json(await missedToday(c.env.DB, dateParam(c.req.query('dayStart'), 'dayStart'))));

app.get('/practise/lately', async (c) => c.json(await missedLately(c.env.DB, new Date())));

app.get('/review', async (c) => {
  const start = dateParam(c.req.query('dayStart'), 'dayStart');
  const end = dateParam(c.req.query('dayEnd'), 'dayEnd');
  return c.json(await reviewQueue(c.env.DB, start, end, 50, new Date()));
});

app.post('/review/:cardId', async (c) => {
  const body = await c.req.json<{ rating: number; hintUsed?: boolean; answer?: string; correct?: boolean; almost?: boolean; durationMs?: number; due?: string }>();
  const result = await submitReview(
    c.env.DB,
    {
      cardId: intParam(c.req.param('cardId'), 'cardId'),
      rating: gradeParam(body.rating),
      hintUsed: Boolean(body.hintUsed),
      answer: body.answer ?? null,
      correct: body.correct ?? null,
      almost: body.almost === true,
      durationMs: typeof body.durationMs === 'number' ? Math.round(body.durationMs) : null,
      due: typeof body.due === 'string' ? body.due : null,
    },
    new Date(),
  );
  return c.json(result);
});

app.get('/lists', async (c) => {
  const start = dateParam(c.req.query('dayStart'), 'dayStart');
  const end = dateParam(c.req.query('dayEnd'), 'dayEnd');
  return c.json(await listLists(c.env.DB, start, end, new Date()));
});

app.post('/lists', async (c) => {
  const { name } = await c.req.json<{ name?: string }>();
  return c.json(await createList(c.env.DB, name, new Date()), 201);
});

app.patch('/lists/:id', async (c) => {
  await updateList(c.env.DB, intParam(c.req.param('id'), 'id'), await c.req.json<ListChanges>(), new Date());
  return c.json({ ok: true });
});

app.get('/lists/:id/words', async (c) => c.json(await listWords(c.env.DB, intParam(c.req.param('id'), 'id'))));

// A word from the dictionary.
app.post('/lists/:id/words', async (c) => {
  const body = await c.req.json<{ dictSeq?: unknown; kanji?: unknown; kana?: unknown; coreMeaning?: unknown }>();
  const entry = await entryBySeq(c.env.DICT, intParam(body.dictSeq, 'dictSeq'));
  if (!entry) throw new AppError(404, 'dictionary entry not found');
  const kanji = body.kanji === null || body.kanji === undefined ? null : String(body.kanji);
  const word = await addFromDict(c.env.DB, intParam(c.req.param('id'), 'id'), entry, { kanji, kana: String(body.kana ?? ''), coreMeaning: body.coreMeaning }, new Date());
  return c.json(word, 201);
});

app.post('/lists/:id/merge', async (c) => {
  const { into } = await c.req.json<{ into: number }>();
  await mergeList(c.env.DB, intParam(c.req.param('id'), 'id'), intParam(into, 'into'), new Date());
  return c.json({ ok: true });
});

app.delete('/lists/:id', async (c) => {
  await deleteList(c.env.DB, intParam(c.req.param('id'), 'id'));
  return c.json({ ok: true });
});

app.get('/dict/status', async (c) => c.json({ ...(await dictStatus(c.env.DICT)), words: await dictCounts(c.env.DB) }));

app.get('/dict/search', async (c) => {
  const { entries, inflections } = await searchDict(c.env.DICT, c.req.query('q') ?? '');
  return c.json({ entries, inflections, mine: await wordsForEntries(c.env.DB, entries.map((e) => e.seq)) });
});

app.get('/dict/entries/:seq', async (c) => {
  const entry = await entryBySeq(c.env.DICT, intParam(c.req.param('seq'), 'seq'));
  if (!entry) throw new AppError(404, 'dictionary entry not found');
  // Your words with this entry, so it can say where you have it.
  return c.json({ entry, mine: await wordsForEntries(c.env.DB, [entry.seq]) });
});

// The dictionary words a long word is made of, e.g. 行方不明 → 行方 + 不明.
app.get('/dict/parts', async (c) => c.json(await wordParts(c.env.DICT, c.req.query('w') ?? '')));

// Looks up the next batch of words that have no entry yet; call until remaining is 0.
app.post('/dict/look-up', async (c) => c.json(await lookUpWords(c.env.DB, c.env.DICT)));

// Kanji: the entries for the kanji in some text (食べ物 → 食, 物), and one
// kanji's page with your words written with it and dictionary words starting
// with it.
app.get('/kanji', async (c) => c.json(await kanjiEntries(c.env.DICT, kanjiCharacters(c.req.query('c') ?? '').slice(0, KANJI_PER_LOOKUP))));

// Kanji by an on or kun reading in hiragana (kou #kanji in the Dictionary).
app.get('/kanji-by-reading', async (c) => c.json(await kanjiByReading(c.env.DICT, (c.req.query('r') ?? '').slice(0, 20))));

app.get('/kanji/:literal', async (c) => {
  const literal = kanjiParam(c.req.param('literal'));
  const [[kanji], dictWords] = await Promise.all([kanjiEntries(c.env.DICT, [literal]), wordsStartingWith(c.env.DICT, literal)]);
  const [words, hook, mine, partPages] = await Promise.all([
    wordsWithKanji(c.env.DB, literal),
    kanjiHook(c.env.DB, literal),
    wordsForEntries(c.env.DB, dictWords.map((e) => e.seq)),
    // Parts that are kanji in their own right (日 in 明, 亻 in 休) open their pages.
    kanjiEntries(c.env.DICT, kanji?.parts ?? []).then((parts) => parts.map((p) => p.literal)),
  ]);
  const [lessons, review] = await Promise.all([courses.lessonsOfKanji(c.env.DB, literal), kanjiReviewInfo(c.env.DB, c.env.DICT, literal)]);
  return c.json({ literal, kanji: kanji ?? null, words, hook, dictWords, mine, partPages, lessons, review });
});

// Body { reading, asked }: a reading asked in review (true) or not (false) whatever your words use, or back to following them (null).
app.put('/kanji/:literal/readings', async (c) => c.json(await setKanjiReading(c.env.DB, c.env.DICT, c.req.param('literal'), await c.req.json(), new Date())));

// Kanji review (worker/kanjiReview.ts): today's kanji with their sides due, how many, and grading one side.
app.get('/kanji-review', async (c) => {
  const start = dateParam(c.req.query('dayStart'), 'dayStart');
  const end = dateParam(c.req.query('dayEnd'), 'dayEnd');
  return c.json(await kanjiReviewQueue(c.env.DB, c.env.DICT, start, end, new Date()));
});

app.get('/kanji-review/count', async (c) => {
  const start = dateParam(c.req.query('dayStart'), 'dayStart');
  const end = dateParam(c.req.query('dayEnd'), 'dayEnd');
  return c.json(await kanjiReviewCount(c.env.DB, c.env.DICT, start, end, new Date()));
});

app.post('/kanji-review/:cardId', async (c) => {
  const body = await c.req.json<{ rating?: unknown; hintUsed?: unknown; answer?: unknown; correct?: unknown; durationMs?: unknown; due?: unknown }>();
  return c.json(
    await submitKanjiReview(
      c.env.DB,
      {
        cardId: intParam(c.req.param('cardId'), 'cardId'),
        rating: gradeParam(body.rating),
        hintUsed: body.hintUsed === true,
        answer: typeof body.answer === 'string' ? body.answer.slice(0, 200) : null,
        correct: typeof body.correct === 'boolean' ? body.correct : null,
        durationMs: typeof body.durationMs === 'number' ? Math.round(body.durationMs) : null,
        due: typeof body.due === 'string' ? body.due : null,
      },
      new Date(),
    ),
  );
});

app.put('/kanji/:literal/hook', async (c) => {
  const literal = kanjiParam(c.req.param('literal'));
  const body = await c.req.json<{ hook?: unknown }>();
  return c.json({ hook: await setKanjiHook(c.env.DB, literal, body.hook ?? null, new Date()) });
});

// Kanji test practice: the lessons, your words that ask about them, and how each question went.
app.get('/kanji-test', async (c) => c.json(await kanjiTestData(c.env.DB, c.env.DICT)));

app.put('/kanji-test/settings', async (c) => c.json(await setKanjiTestSettings(c.env.DB, await c.req.json(), new Date())));

app.put('/kanji-test/later', async (c) => {
  const body = await c.req.json<{ kanji?: unknown; later?: unknown }>();
  return c.json({ later: await setKanjiLater(c.env.DB, body.kanji, body.later, new Date()) });
});

app.post('/kanji-test/answer', async (c) => {
  const body = await c.req.json<{ question?: unknown; right?: unknown }>();
  await recordKanjiAnswer(c.env.DB, body.question, body.right, new Date());
  return c.json({ ok: true });
});

// Kanji tests with a scope (worker/kanjiTests.ts): a name, a date and the lessons covered.
app.get('/kanji-tests', async (c) => c.json(await tests.listTests(c.env.DB)));

app.post('/kanji-tests', async (c) => c.json(await tests.createTest(c.env.DB, await c.req.json(), new Date()), 201));

app.put('/kanji-tests/:id', async (c) => c.json(await tests.updateTest(c.env.DB, intParam(c.req.param('id'), 'id'), await c.req.json(), new Date())));

app.delete('/kanji-tests/:id', async (c) => {
  await tests.deleteTest(c.env.DB, intParam(c.req.param('id'), 'id'));
  return c.json({ ok: true });
});

// Kanji courses and lessons (worker/kanjiCourses.ts).
app.get('/kanji-courses', async (c) => c.json(await courses.listCourses(c.env.DB)));

app.post('/kanji-courses', async (c) => c.json(await courses.createCourse(c.env.DB, await c.req.json(), new Date())));

app.put('/kanji-courses/:id', async (c) => {
  await courses.updateCourse(c.env.DB, intParam(c.req.param('id'), 'id'), await c.req.json(), new Date());
  return c.json({ ok: true });
});

app.delete('/kanji-courses/:id', async (c) => {
  await courses.deleteCourse(c.env.DB, intParam(c.req.param('id'), 'id'));
  return c.json({ ok: true });
});

app.post('/kanji-courses/:id/lessons', async (c) => c.json(await courses.createLesson(c.env.DB, intParam(c.req.param('id'), 'id'), await c.req.json(), new Date())));

// Words of a list proposed for the course's lessons, going by their kanji.
app.get('/kanji-courses/:id/proposals', async (c) =>
  c.json(await courses.lessonProposals(c.env.DB, intParam(c.req.query('list'), 'list'), intParam(c.req.param('id'), 'id'))),
);

app.get('/kanji-lessons/:id', async (c) => c.json(await courses.getLesson(c.env.DB, intParam(c.req.param('id'), 'id'))));

app.put('/kanji-lessons/:id', async (c) => {
  await courses.updateLesson(c.env.DB, intParam(c.req.param('id'), 'id'), await c.req.json(), new Date());
  return c.json({ ok: true });
});

// A batch of a lesson to learn (1-based), and marking kanji introduced: after a batch's check, or "I know these".
app.get('/kanji-lessons/:id/batches/:n', async (c) =>
  c.json(await batchData(c.env.DB, c.env.DICT, intParam(c.req.param('id'), 'id'), intParam(c.req.param('n'), 'n'))),
);

app.put('/kanji/introduced', async (c) => {
  const body = await c.req.json<{ kanji?: unknown; introduced?: unknown } | null>();
  await setKanjiIntroduced(c.env.DB, body?.kanji, body?.introduced, new Date());
  return c.json({ ok: true });
});

app.delete('/kanji-lessons/:id', async (c) => {
  await courses.deleteLesson(c.env.DB, intParam(c.req.param('id'), 'id'));
  return c.json({ ok: true });
});

app.post('/kanji-lessons/links/remove', async (c) => {
  const body = await c.req.json<{ links?: unknown } | null>();
  return c.json(await courses.unlinkWords(c.env.DB, body?.links));
});

app.post('/kanji-lessons/links', async (c) => {
  const body = await c.req.json<{ links?: unknown } | null>();
  return c.json(await courses.linkWords(c.env.DB, body?.links, new Date()));
});

app.delete('/kanji-lessons/:id/words/:wordId', async (c) => {
  await courses.unlinkWord(c.env.DB, intParam(c.req.param('id'), 'id'), intParam(c.req.param('wordId'), 'wordId'));
  return c.json({ ok: true });
});

// A word's kanji lessons: the ones it's in, and the ones whose kanji it's written with.
app.get('/words/:id/kanji-lessons', async (c) => c.json(await courses.wordLessons(c.env.DB, intParam(c.req.param('id'), 'id'))));

// Body { lessonId, linked }: links the word to the lesson, or takes it out.
app.put('/words/:id/kanji-lessons', async (c) => c.json(await courses.setWordLesson(c.env.DB, intParam(c.req.param('id'), 'id'), await c.req.json(), new Date())));

// Body { listId, member }: puts the word in the list, or takes it out (a word can be in several).
app.put('/words/:id/lists', async (c) => {
  const body = await c.req.json<{ listId?: unknown; member?: unknown }>();
  if (typeof body.member !== 'boolean') throw new AppError(400, 'member must be true or false');
  return c.json(await setWordList(c.env.DB, intParam(c.req.param('id'), 'id'), intParam(body.listId, 'listId'), body.member, new Date()));
});

// Pairs and pair sets (worker/pairs.ts).
app.get('/pair-sets', async (c) => c.json(await pairs.listSets(c.env.DB)));
app.post('/pair-sets', async (c) => c.json(await pairs.createSet(c.env.DB, await c.req.json(), new Date()), 201));
app.get('/pair-sets/:id', async (c) => c.json(await pairs.getSet(c.env.DB, intParam(c.req.param('id'), 'id'))));
app.put('/pair-sets/:id', async (c) => {
  await pairs.renameSet(c.env.DB, intParam(c.req.param('id'), 'id'), await c.req.json(), new Date());
  return c.json({ ok: true });
});
app.delete('/pair-sets/:id', async (c) => c.json(await pairs.deleteSet(c.env.DB, intParam(c.req.param('id'), 'id'))));
app.post('/pairs', async (c) => c.json(await pairs.createPair(c.env.DB, await c.req.json(), new Date()), 201));
// The pairs a word is in: ?seq= its dictionary entry, ?kana= and ?kanji= its spelling.
app.get('/pairs/of-word', async (c) => {
  const seq = c.req.query('seq');
  return c.json(await pairs.pairsOfWord(c.env.DB, { seq: seq ? intParam(seq, 'seq') : null, kanji: c.req.query('kanji') || null, kana: c.req.query('kana') ?? '' }));
});
// Pair review (worker/pairReview.ts): marking pairs introduced (a group's check, or "I know these"), today's pairs, how many, and grading one.
app.put('/pairs/introduced', async (c) => {
  const body = await c.req.json<{ pairs?: unknown; introduced?: unknown } | null>();
  await setPairsIntroduced(c.env.DB, body?.pairs, body?.introduced, new Date());
  return c.json({ ok: true });
});
// Pair test practice: the pairs missed last time, and keeping each side's answer.
app.get('/pair-practice', async (c) => c.json({ missed: await missedInPractice(c.env.DB) }));
app.post('/pair-practice', async (c) => {
  await recordPractice(c.env.DB, await c.req.json(), new Date());
  return c.json({ ok: true });
});
app.get('/pair-review', async (c) =>
  c.json(await pairReviewQueue(c.env.DB, dateParam(c.req.query('dayStart'), 'dayStart'), dateParam(c.req.query('dayEnd'), 'dayEnd'), new Date())),
);
app.get('/pair-review/count', async (c) =>
  c.json(await pairReviewCount(c.env.DB, dateParam(c.req.query('dayStart'), 'dayStart'), dateParam(c.req.query('dayEnd'), 'dayEnd'), new Date())),
);
app.post('/pair-review/:cardId', async (c) => {
  const body = await c.req.json<{ rating?: unknown; answer?: unknown; correct?: unknown; durationMs?: unknown; due?: unknown }>();
  return c.json(
    await submitPairReview(
      c.env.DB,
      {
        cardId: intParam(c.req.param('cardId'), 'cardId'),
        rating: gradeParam(body.rating),
        answer: typeof body.answer === 'string' ? body.answer.slice(0, 200) : null,
        correct: typeof body.correct === 'boolean' ? body.correct : null,
        durationMs: typeof body.durationMs === 'number' ? Math.round(body.durationMs) : null,
        due: typeof body.due === 'string' ? body.due : null,
      },
      new Date(),
    ),
  );
});
app.get('/pairs/:id', async (c) => c.json(await pairs.getPair(c.env.DB, intParam(c.req.param('id'), 'id'))));
app.put('/pairs/:id', async (c) => c.json(await pairs.updatePair(c.env.DB, intParam(c.req.param('id'), 'id'), await c.req.json(), new Date())));
app.delete('/pairs/:id', async (c) => {
  await pairs.deletePair(c.env.DB, intParam(c.req.param('id'), 'id'));
  return c.json({ ok: true });
});

// The grammar map (worker/grammar.ts): your state for each point; the map itself is in the code.
app.get('/grammar/states', async (c) => c.json(await grammarStates(c.env.DB)));
// Body { state }: 'school', 'known', or null for not yet.
app.put('/grammar/states/:id', async (c) => {
  const body = (await c.req.json().catch(() => null)) as { state?: unknown } | null;
  return c.json(await setGrammarState(c.env.DB, c.req.param('id'), body?.state === undefined ? undefined : body.state, new Date()));
});

// Reading manga and books (worker/reading.ts): the chapters, adding them from a file, one to read, the page you're on, and a chapter done.
app.get('/reading/chapters', async (c) => c.json(await reading.listChapters(c.env.DB)));
app.post('/reading/chapters', async (c) => c.json(await reading.saveChapters(c.env.DB, await c.req.json(), new Date())));
app.get('/reading/chapters/:id', async (c) => c.json(await reading.getChapter(c.env.DB, intParam(c.req.param('id'), 'id'))));
app.put('/reading/chapters/:id/page', async (c) => {
  const body = await c.req.json<{ page?: unknown; done?: unknown } | null>();
  return c.json(await reading.setPage(c.env.DB, intParam(c.req.param('id'), 'id'), body?.page, body?.done === true, new Date()));
});
app.delete('/reading/chapters/:id', async (c) => {
  await reading.deleteChapter(c.env.DB, intParam(c.req.param('id'), 'id'));
  return c.json({ ok: true });
});

// Easy news (worker/news.ts): when you last read a story, and Today's weekly line.
app.get('/news', async (c) => c.json(await getNews(c.env.DB)));
app.post('/news', async (c) => c.json(await changeNews(c.env.DB, await c.req.json().catch(() => null), new Date())));

// JLPT-style listening (worker/listening.ts): the tests, adding them from a file, today's questions, answering one, and what catches you.
app.get('/listening/tests', async (c) => c.json(await listening.listTests(c.env.DB)));
app.post('/listening/tests', async (c) => c.json(await listening.saveTests(c.env.DB, await c.req.json(), new Date())));
app.delete('/listening/tests/:id', async (c) => {
  await listening.deleteTest(c.env.DB, intParam(c.req.param('id'), 'id'));
  return c.json({ ok: true });
});
// ?more=3: that many more beyond the day's questions; ?trap=changed a practice round of questions with that trap.
app.get('/listening/today', async (c) => {
  const more = c.req.query('more');
  const extra = more ? intParam(more, 'more') : 0;
  if (extra < 0 || extra > 20) throw new AppError(400, 'more must be 0–20');
  const trap = c.req.query('trap') ?? null;
  if (trap !== null && !isTrapKind(trap)) throw new AppError(400, `trap must be one of ${Object.keys(TRAP_KINDS).join(', ')}`);
  return c.json(await listening.today(c.env.DB, dateParam(c.req.query('dayStart'), 'dayStart'), new Date(), LISTENING_PER_DAY, extra, trap));
});
app.get('/listening/stats', async (c) => c.json(await listening.stats(c.env.DB)));
// The exam: the card's state (?dayStart for the day's level and when it's due), starting one on a test not heard,
// one exam, an answer in it ({picked: null}: none in time), and ending it where it is.
app.get('/listening/exams', async (c) => c.json(await listening.exams(c.env.DB, dateParam(c.req.query('dayStart'), 'dayStart'))));
app.post('/listening/exams', async (c) => {
  const body = await c.req.json<{ testId?: unknown } | null>();
  return c.json(await listening.startExam(c.env.DB, intParam(body?.testId, 'testId'), new Date()));
});
app.get('/listening/exams/:id', async (c) => c.json(await listening.exam(c.env.DB, intParam(c.req.param('id'), 'id'))));
app.post('/listening/exams/:id/answers', async (c) => {
  const body = await c.req.json<{ questionId?: unknown; picked?: unknown } | null>();
  return c.json(await listening.examAnswer(c.env.DB, intParam(c.req.param('id'), 'id'), intParam(body?.questionId, 'questionId'), body?.picked, new Date()));
});
app.post('/listening/exams/:id/finish', async (c) => c.json(await listening.finishExam(c.env.DB, intParam(c.req.param('id'), 'id'), new Date())));
// The level of the day's questions: {level: 'N4'}, null for every level, or 'auto'.
app.put('/listening/level', async (c) => {
  const body = await c.req.json<{ level?: unknown } | null>();
  return c.json(await listening.setLevel(c.env.DB, body?.level, new Date()));
});
app.post('/listening/questions/:id/answer', async (c) => {
  const body = await c.req.json<{ picked?: unknown } | null>();
  return c.json(await listening.answer(c.env.DB, intParam(c.req.param('id'), 'id'), body?.picked, new Date()));
});
// A question's words, once answered, with the ones you have.
app.get('/listening/questions/:id/words', async (c) => c.json(await listening.questionWords(c.env.DB, intParam(c.req.param('id'), 'id'))));
// Where a question ends, moved when it stopped too early or too late.
app.put('/listening/questions/:id/end', async (c) => {
  const body = await c.req.json<{ end?: unknown } | null>();
  return c.json(await listening.setEnd(c.env.DB, intParam(c.req.param('id'), 'id'), body?.end));
});
// The right answer, as the video shows it, for a question whose file didn't say; {fix: true} in place of the file's.
app.put('/listening/questions/:id/answer', async (c) => {
  const body = await c.req.json<{ answer?: unknown; fix?: unknown } | null>();
  return c.json(await listening.setAnswer(c.env.DB, intParam(c.req.param('id'), 'id'), body?.answer, body?.fix === true));
});

app.get('/study', async (c) => c.json(await getStudy(c.env.DB)));

app.put('/study', async (c) => c.json(await setStudy(c.env.DB, await c.req.json(), new Date())));

app.get('/furigana', async (c) => c.json(await getFurigana(c.env.DB)));

app.put('/furigana', async (c) => c.json(await setFurigana(c.env.DB, await c.req.json(), new Date())));

app.post('/furigana/hint', async (c) => {
  const body = await c.req.json<{ wordId: number; kanji: string }>();
  return c.json(await recordFuriganaHint(c.env.DB, intParam(body.wordId, 'wordId'), String(body.kanji ?? ''), new Date()));
});

app.get('/backup', async (c) => {
  const backup = await exportAll(c.env.DB, new Date());
  c.header('Content-Disposition', `attachment; filename="${backupFileName(backup.exportedAt)}"`);
  c.header('Cache-Control', 'no-store');
  return c.json(backup);
});

app.get('/backup/nightly', async (c) => c.json(await nightlyStatus(c.env.BACKUPS)));

// Test-only endpoints, never enabled in production.
app.use('/test/*', async (c, next) => {
  if (c.env.ALLOW_TEST_ENDPOINTS !== '1') return c.json({ error: 'not found' }, 404);
  await next();
});
app.post('/test/reset', async (c) => {
  await resetAll(c.env.DB);
  await clearNightly(c.env.BACKUPS);
  return c.json({ ok: true });
});
app.post('/test/nightly', async (c) => c.json({ key: await saveNightly(c.env.DB, c.env.BACKUPS, new Date()) }));
app.post('/test/make-due', async (c) => {
  const direction = c.req.query('direction');
  if (direction !== undefined && direction !== 'jp_en' && direction !== 'en_jp') throw new AppError(400, 'direction must be jp_en or en_jp');
  await makeAllDue(c.env.DB, new Date(), direction);
  return c.json({ ok: true });
});
// Body { vectors? }: only those sides due now, the others in a week.
app.post('/test/kanji-due', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { vectors?: string[] };
  await makeKanjiDue(c.env.DB, new Date(), body.vectors);
  return c.json({ ok: true });
});
// Body { sides? }: only those sides due now, the others in a week.
app.post('/test/pairs-due', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { sides?: string[] };
  await makePairsDue(c.env.DB, new Date(), body.sides);
  return c.json({ ok: true });
});
app.post('/test/lapses/:wordId', async (c) => {
  await setLapses(c.env.DB, intParam(c.req.param('wordId'), 'wordId'), intParam(c.req.query('n'), 'n'));
  return c.json({ ok: true });
});

app.all('*', (c) => c.json({ error: 'not found' }, 404));

export default {
  fetch: app.fetch,
  // The cron in wrangler.jsonc: one copy of the database a night.
  async scheduled(controller, env) {
    await saveNightly(env.DB, env.BACKUPS, new Date(controller.scheduledTime));
  },
} satisfies ExportedHandler<Env>;
