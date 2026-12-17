import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type ListSummary } from '../api';
import { firstTimes, KanjiGo, newGo, type Go } from '../components/KanjiGo';
import { KanjiTestPlans } from '../components/KanjiTestPlans';
import { Notice, plural } from '../components/ui';
import { useSettings } from '../settings';
import { GO_SIZES, KIND_LABELS, nearestTest, readiness, orderQuestions, pickGo, QUESTION_KINDS, readinessText, testQuestions, wordsForLessons, type KanjiTestData, type KanjiTestPlan, type QuestionKind } from '../../shared/kanjiTest';
import { lessonName } from '../../shared/kanjiCourse';

// Kanji test practice (#/kanji-test; Mikita, 2–3 Dec 2026): a kanji course's
// lessons (the class's 200 N4 kanji to begin with), each kanji Now or Later,
// and practice the way the test asks, from the lessons' words and the words
// in the course's list. Nothing goes to FSRS: a miss comes
// back after a few others until it's right, and each question's first answer
// is counted for "Weakest first".

type Order = 'shuffled' | 'weakest';


// A go is kept on this device as you answer (Mikita, 8 Dec: "if I make a
// break"), so End, leaving the screen or a reload doesn't lose your place:
// Continue carries on. Finishing it, or starting a new one, forgets it. Going
// over the missed ones isn't kept, so it doesn't replace a go left unfinished.
const GO_KEY = 'shiori.kanjiTest.go';

function savedGo(): Go | null {
  try {
    const go = JSON.parse(localStorage.getItem(GO_KEY) ?? 'null') as Go | null;
    const fits = go && Array.isArray(go.queue) && Array.isArray(go.missed) && Number.isInteger(go.index) && go.index >= 0 && go.index < go.queue.length && go.queue.every((x) => typeof x?.q?.key === 'string');
    return fits ? go : null;
  } catch {
    return null;
  }
}

function saveGo(go: Go | null) {
  try {
    if (go && go.index < go.queue.length) localStorage.setItem(GO_KEY, JSON.stringify(go));
    else localStorage.removeItem(GO_KEY);
  } catch {
    // Private mode or full storage: the go still works, it just isn't kept.
  }
}

/** The test prepared for when you come in: the one asked for (?test=), else the nearest, else none (every lesson). */
function startingTest(tests: readonly KanjiTestPlan[], asked: number | null) {
  return tests.find((t) => t.id === asked) ?? nearestTest(tests, new Date());
}

export function KanjiTest({ testId = null }: { testId?: number | null }) {
  const [data, setData] = useState<KanjiTestData | null>(null);
  const [lists, setLists] = useState<ListSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [lessons, setLessons] = useState<Set<number> | null>(null);
  // The test whose lessons are picked (null once you pick others).
  const [preparing, setPreparing] = useState<number | null>(null);
  const [kinds, setKinds] = useState<Set<QuestionKind>>(new Set(QUESTION_KINDS));
  const [order, setOrder] = useState<Order>('shuffled');
  const [session, setSession] = useState<Go | null>(null);
  const [settings, setSettings] = useSettings();
  // Each go is a new session: going again over the missed ones mustn't keep the last one's place.
  const [round, setRound] = useState(0);
  // The round of the go kept on this device: the one started or continued, not a go over its misses.
  const [kept, setKept] = useState(0);

  // You picked lessons since a fresh load began: it mustn't undo them when it lands late (React's dev double effect loads twice).
  const picked = useRef(false);
  /**
   * Fresh: pick the lessons again (coming in, or another course). A test of
   * another course (Home's link to the nearest) switches to its course.
   */
  const load = (fresh = false) => {
    if (fresh) picked.current = false;
    return api.kanjiTest().then(async (d) => {
      if (fresh && testId !== null && !d.tests.some((t) => t.id === testId)) {
        const asked = (await api.kanjiTests()).find((t) => t.id === testId);
        if (asked && asked.courseId !== d.settings.courseId) {
          await api.setKanjiTestSettings({ courseId: asked.courseId });
          d = await api.kanjiTest();
        }
      }
      setData(d);
      if (!fresh || picked.current) return;
      const test = startingTest(d.tests, testId);
      setPreparing(test?.id ?? null);
      setLessons(new Set(test ? test.lessons : d.lessons.map((x) => x.lesson)));
    }, (e: Error) => setError(e.message));
  };
  useEffect(() => {
    load(true);
    api.lists().then(setLists, () => undefined);
  }, []);

  /** The Now kanji of the lessons picked. */
  const kanji = useMemo(() => (data && lessons ? data.lessons.filter((l) => lessons.has(l.lesson)).flatMap((l) => l.kanji.filter((k) => !k.later)) : []), [data, lessons]);
  const lessonReady = useMemo(() => new Map(data ? data.lessons.map((l) => [l.lesson, readiness([l], data.words, data.stats)] as const) : []), [data]);
  const questions = useMemo(() => (data && lessons ? testQuestions(wordsForLessons(data.words, lessons), kanji, kinds, Math.random) : []), [data, lessons, kanji, kinds]);

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data || !lessons) return <p className="muted">Loading…</p>;

  if (session) {
    return (
      <KanjiGo
        key={round}
        go={session}
        save={round === kept ? saveGo : undefined}
        title="Kanji test practice"
        endLabel="Back to the lessons"
        test={new Map(data.lessons.flatMap((l) => l.kanji.map((k) => [k.literal, { note: `Test ${lessonName(l.label)}`, later: k.later }] as const)))}
        onEnd={(again) => {
          setSession(again.length ? newGo(orderQuestions(again, 'shuffled', {}, Math.random)) : null);
          setRound((r) => r + 1);
          if (!again.length) load();
        }}
      />
    );
  }

  const setLater = async (literals: string[], later: boolean) => {
    try {
      const saved = await api.setKanjiLater(literals, later);
      const set = new Set(saved.later);
      setData({ ...data, lessons: data.lessons.map((l) => ({ ...l, kanji: l.kanji.map((k) => ({ ...k, later: set.has(k.literal) })) })) });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const saveSettings = async (changes: Parameters<typeof api.setKanjiTestSettings>[0]) => {
    try {
      const settings = await api.setKanjiTestSettings(changes);
      if (changes.courseId !== undefined) {
        await load(true);
      } else if (changes.listId !== undefined) await load();
      else setData({ ...data, settings });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const pickLessons = (next: Set<number>) => {
    picked.current = true;
    setLessons(next);
    const test = data.tests.find((t) => t.id === preparing);
    if (test && (test.lessons.length !== next.size || test.lessons.some((id) => !next.has(id)))) setPreparing(null);
  };
  const toggle = <T,>(set: Set<T>, item: T) => {
    const next = new Set(set);
    if (!next.delete(item)) next.add(item);
    return next;
  };
  // A go left unfinished on this device (read again each time you're back from one).
  const paused = savedGo();
  const list = lists.find((l) => l.id === data.settings.listId);
  const wordsAsked = new Set(questions.flatMap((q) => ('word' in q ? [q.word.id] : []))).size;

  return (
    <div className="stack">
      <h1>Kanji test</h1>
      <p className="muted">
        A kanji course, lesson by lesson. Practise it the way the test asks: read a word, write it from its reading, pick it among look-alikes, recall a kanji’s
        meaning. Tap a kanji to put it off for later. Nothing here changes your reviews.
      </p>
      <p className="small">
        <a href="#/kanji-courses">Kanji courses</a>: lessons, their kanji and their words.
      </p>

      {data.settings.courseId !== null && (
        <KanjiTestPlans
          key={data.settings.courseId}
          courseId={data.settings.courseId}
          lessons={data.lessons}
          tests={data.tests}
          picked={lessons}
          preparing={preparing}
          readiness={(lessonIds) => readiness(data.lessons.filter((l) => lessonIds.includes(l.lesson)), data.words, data.stats)}
          onPrepare={(t) => {
            picked.current = true;
            setLessons(new Set(t.lessons));
            setPreparing(t.id);
          }}
          onChange={(tests) => {
            setData({ ...data, tests });
            if (preparing !== null && !tests.some((t) => t.id === preparing)) setPreparing(null);
          }}
        />
      )}

      <section className="card stack stack--tight" aria-label="Words">
        {data.courses.length > 1 && (
          <label className="row row--between">
            <span>Course</span>
            <select value={data.settings.courseId ?? ''} onChange={(e) => saveSettings({ courseId: Number(e.target.value) })} aria-label="Course">
              {data.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="row row--between">
          <span>Words from</span>
          <select value={data.settings.listId ?? ''} onChange={(e) => e.target.value && saveSettings({ listId: Number(e.target.value) })} aria-label="Words from">
            {data.settings.listId === null && <option value="">Pick a list</option>}
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <p className="small muted">
          {list ? `${plural(data.words.length, 'word')} written with kanji, in ${list.name} or linked to a lesson.` : 'Questions about words come from the lessons’ words and the list you pick: your class kanji vocab.'}
        </p>
      </section>

      <section className="card stack stack--tight" aria-label="Practice">
        <fieldset className="plain-fieldset stack stack--tight">
          <legend>Questions</legend>
          <div className="chips">
            {QUESTION_KINDS.map((kind) => (
              <button key={kind} type="button" className={`chip${kinds.has(kind) ? ' is-active' : ''}`} aria-pressed={kinds.has(kind)} onClick={() => setKinds(toggle(kinds, kind))}>
                {KIND_LABELS[kind]}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="plain-fieldset stack stack--tight">
          <legend>Order</legend>
          <div className="chips">
            {(['shuffled', 'weakest'] as const).map((o) => (
              <button key={o} type="button" className={`chip${order === o ? ' is-active' : ''}`} aria-pressed={order === o} onClick={() => setOrder(o)}>
                {o === 'shuffled' ? 'Shuffled' : 'Weakest first'}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="plain-fieldset stack stack--tight">
          <legend>Questions per go</legend>
          <div className="chips">
            {GO_SIZES.map((size) => (
              <button key={size ?? 'all'} type="button" className={`chip${settings.kanjiGoSize === size ? ' is-active' : ''}`} aria-pressed={settings.kanjiGoSize === size} onClick={() => setSettings({ kanjiGoSize: size })}>
                {size ?? 'All'}
              </button>
            ))}
          </div>
        </fieldset>
        <p data-testid="kanji-test-summary">
          {plural(questions.length, 'question')} on {plural(kanji.length, 'kanji', 'kanji')}
          {wordsAsked > 0 && `, from ${plural(wordsAsked, 'word')}`}.
        </p>
        {kanji.length > 0 && wordsAsked === 0 && kinds.has('reading') && (
          <Notice>None of the words in {list?.name ?? 'the list'} is written with these kanji yet, so only meanings are asked.</Notice>
        )}
        {settings.kanjiGoSize !== null && questions.length > settings.kanjiGoSize && (
          <p className="small muted" data-testid="kanji-go-size">
            A go asks {settings.kanjiGoSize} of them: the ones you missed, then the ones not answered yet.
          </p>
        )}
        {paused && (
          <button type="button" className="button button--primary button--wide" onClick={() => {
              setKept(round);
              setSession(paused);
            }}>
            Continue ({firstTimes(paused, paused.index)} of {firstTimes(paused)} left)
          </button>
        )}
        <button
          type="button"
          className={`button button--wide${paused ? '' : ' button--primary'}`}
          disabled={questions.length === 0}
          onClick={() => {
            setKept(round);
            setSession(newGo(pickGo(questions, order, data.stats, settings.kanjiGoSize, Math.random)));
          }}
        >
          {paused ? 'Start a new go' : 'Start'}
        </button>
      </section>
      <section className="stack stack--tight" aria-label="Lessons">
        <div className="row row--between">
          <h2>Lessons</h2>
          <button type="button" className="link-button" onClick={() => pickLessons(lessons.size === data.lessons.length ? new Set() : new Set(data.lessons.map((l) => l.lesson)))}>
            {lessons.size === data.lessons.length ? 'Pick none' : 'Pick all'}
          </button>
        </div>
        <ul className="kanji-lessons">
          {data.lessons.map((l) => {
            const allLater = l.kanji.every((k) => k.later);
            return (
              <li key={l.lesson} className="kanji-lesson" data-testid="kanji-lesson">
                <div className="row row--between">
                  <label className="kanji-lesson__name">
                    <input type="checkbox" checked={lessons.has(l.lesson)} onChange={() => pickLessons(toggle(lessons, l.lesson))} />
                    <span>
                      {lessonName(l.label)} <span lang="ja">{l.theme}</span>
                    </span>
                  </label>
                  <button type="button" className="link-button small" onClick={() => setLater(l.kanji.map((k) => k.literal), !allLater)}>
                    {allLater ? 'All now' : 'All later'}
                  </button>
                </div>
                {lessonReady.get(l.lesson) && (
                  <p className="small muted kanji-lesson__ready" data-testid="lesson-readiness">
                    {readinessText(lessonReady.get(l.lesson)!)}
                  </p>
                )}
                <div className="kanji-lesson__kanji">
                  {l.kanji.map((k) => (
                    <span key={k.literal} className="kanji-lesson__item">
                      <button
                        type="button"
                        lang="ja"
                        className={`kanji-chip${k.later ? ' is-later' : ''}`}
                        aria-pressed={!k.later}
                        aria-label={`${k.literal}${k.meanings.length ? `: ${k.meanings.slice(0, 2).join(', ')}` : ''}, ${k.later ? 'later' : 'now'}`}
                        onClick={() => setLater([k.literal], !k.later)}
                      >
                        {k.literal}
                      </button>
                    </span>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="small muted">Faded kanji are for later: no questions about them, nor about words written only with kanji for later.</p>
      </section>

    </div>
  );
}
