import { useEffect, useMemo, useState } from 'react';
import { api, type ListSummary } from '../api';
import { KanjiQuestion, type TestKanjiPlace } from '../components/KanjiQuestion';
import { Notice, plural, Progress } from '../components/ui';
import { kanjiHref } from '../nav';
import { retryAt } from '../../shared/pageSession';
import { KIND_LABELS, orderQuestions, QUESTION_KINDS, testIn, testQuestions, type KanjiTestData, type Question, type QuestionKind } from '../../shared/kanjiTest';

// Kanji test practice (#/kanji-test; Mikita, 2–3 Dec 2026): the class's 200
// N4 kanji by lesson, each Now or Later, and practice the way the test asks,
// from your words in the kanji vocab list. Nothing goes to FSRS: a miss comes
// back after a few others until it's right, and each question's first answer
// is counted for "Weakest first".

type Order = 'shuffled' | 'weakest';

export function KanjiTest() {
  const [data, setData] = useState<KanjiTestData | null>(null);
  const [lists, setLists] = useState<ListSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [lessons, setLessons] = useState<Set<number> | null>(null);
  const [kinds, setKinds] = useState<Set<QuestionKind>>(new Set(QUESTION_KINDS));
  const [order, setOrder] = useState<Order>('shuffled');
  const [session, setSession] = useState<Question[] | null>(null);
  /** Counts the goes, so a go at the missed ones starts afresh rather than on the last one's end. */
  const [round, setRound] = useState(0);

  const load = () =>
    api.kanjiTest().then((d) => {
      setData(d);
      setLessons((l) => l ?? new Set(d.lessons.map((x) => x.lesson)));
    }, (e: Error) => setError(e.message));
  useEffect(() => {
    load();
    api.lists().then(setLists, () => undefined);
  }, []);

  /** The Now kanji of the lessons picked. */
  const kanji = useMemo(() => (data && lessons ? data.lessons.filter((l) => lessons.has(l.lesson)).flatMap((l) => l.kanji.filter((k) => !k.later)) : []), [data, lessons]);
  const questions = useMemo(() => (data ? testQuestions(data.words, kanji, kinds, Math.random) : []), [data, kanji, kinds]);

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data || !lessons) return <p className="muted">Loading…</p>;

  if (session) {
    return (
      <KanjiSession
        key={round}
        questions={session}
        test={new Map(data.lessons.flatMap((l) => l.kanji.map((k) => [k.literal, { lesson: l.lesson, later: k.later }] as const)))}
        onEnd={(again) => {
          setRound((r) => r + 1);
          setSession(again.length ? orderQuestions(again, 'shuffled', {}, Math.random) : null);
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
      if (changes.listId !== undefined) await load();
      else setData({ ...data, settings });
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const toggle = <T,>(set: Set<T>, item: T) => {
    const next = new Set(set);
    if (!next.delete(item)) next.add(item);
    return next;
  };
  const countdown = testIn(data.settings.date, new Date());
  const list = lists.find((l) => l.id === data.settings.listId);
  const wordsAsked = new Set(questions.flatMap((q) => ('word' in q ? [q.word.id] : []))).size;

  return (
    <div className="stack">
      <h1>Kanji test</h1>
      <p className="muted">
        The class’s N4 kanji, lesson by lesson. Practise them the way the test asks: read a word, write it from its reading, pick it among look-alikes, recall a kanji’s
        meaning. Tap a kanji to put it off for later. Nothing here changes your reviews.
      </p>

      <section className="card stack stack--tight" aria-label="Test">
        <label className="row row--between">
          <span>Test date</span>
          <input type="date" value={data.settings.date ?? ''} onChange={(e) => saveSettings({ date: e.target.value || null })} />
        </label>
        {countdown && <p className="small muted" data-testid="test-countdown">{countdown}</p>}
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
          {list ? `${plural(data.words.length, 'word')} in ${list.name} written with kanji.` : 'Questions about words come from the list you pick: your class kanji vocab.'}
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
        <p data-testid="kanji-test-summary">
          {plural(questions.length, 'question')} on {plural(kanji.length, 'kanji', 'kanji')}
          {wordsAsked > 0 && `, from ${plural(wordsAsked, 'word')}`}.
        </p>
        {kanji.length > 0 && wordsAsked === 0 && kinds.has('reading') && (
          <Notice>None of the words in {list?.name ?? 'the list'} is written with these kanji yet, so only meanings are asked.</Notice>
        )}
        <button type="button" className="button button--primary button--wide" disabled={questions.length === 0} onClick={() => setSession(orderQuestions(questions, order, data.stats, Math.random))}>
          Start
        </button>
      </section>
      <section className="stack stack--tight" aria-label="Lessons">
        <div className="row row--between">
          <h2>Lessons</h2>
          <button type="button" className="link-button" onClick={() => setLessons(lessons.size === data.lessons.length ? new Set() : new Set(data.lessons.map((l) => l.lesson)))}>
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
                    <input type="checkbox" checked={lessons.has(l.lesson)} onChange={() => setLessons(toggle(lessons, l.lesson))} />
                    <span>
                      L{l.lesson} <span lang="ja">{l.theme}</span>
                    </span>
                  </label>
                  <button type="button" className="link-button small" onClick={() => setLater(l.kanji.map((k) => k.literal), !allLater)}>
                    {allLater ? 'All now' : 'All later'}
                  </button>
                </div>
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

/**
 * One go through the questions: a miss comes back after a few others until
 * it's right; only the first answer counts. At the end, what was missed, by
 * kanji, to go through again.
 */
function KanjiSession({ questions, test, onEnd }: { questions: Question[]; test: TestKanjiPlace; onEnd: (again: Question[]) => void }) {
  const [queue, setQueue] = useState(questions.map((q) => ({ q, retry: false })));
  const [index, setIndex] = useState(0);
  const [missed, setMissed] = useState<Question[]>([]);
  const [failed, setFailed] = useState(false);

  if (index >= queue.length) {
    const byKanji = new Map<string, number>();
    for (const q of missed) for (const k of q.kanji) byKanji.set(k, (byKanji.get(k) ?? 0) + 1);
    return (
      <div className="stack">
        <h1>Kanji test practice</h1>
        <Notice kind={missed.length ? 'info' : 'success'}>
          {missed.length ? `Done. You missed ${plural(missed.length, 'question')} the first time.` : `Done, all ${plural(questions.length, 'question')} right the first time.`}
        </Notice>
        {failed && <Notice kind="error">Some answers couldn’t be saved, so Weakest first may not know about them.</Notice>}
        {byKanji.size > 0 && (
          <section className="stack stack--tight" aria-label="Missed kanji">
            <h2>Missed, by kanji</h2>
            <p className="kanji-missed" lang="ja" data-testid="missed-kanji">
              {[...byKanji].sort((a, b) => b[1] - a[1]).map(([k, n]) => (
                <a key={k} href={kanjiHref(k)} className="kanji-chip" title={`${plural(n, 'miss', 'misses')}`}>
                  {k}
                </a>
              ))}
            </p>
          </section>
        )}
        {missed.length > 0 && (
          <button type="button" className="button button--primary button--wide" onClick={() => onEnd(missed)}>
            Practise the missed ones
          </button>
        )}
        <button type="button" className="button button--wide" onClick={() => onEnd([])}>
          Back to the lessons
        </button>
      </div>
    );
  }

  const { q, retry } = queue[index];
  const firstTimes = queue.filter((x) => !x.retry).length;
  const doneFirst = queue.slice(0, index).filter((x) => !x.retry).length;
  return (
    <div className="stack">
      <div className="row row--between">
        <span className="small muted">
          {KIND_LABELS[q.kind]}
          {retry && ' · again'}
        </span>
        <button type="button" className="link-button small" onClick={() => setIndex(queue.length)}>
          End
        </button>
      </div>
      <Progress done={doneFirst} total={firstTimes} />
      <KanjiQuestion
        key={`${index}:${q.key}`}
        question={q}
        test={test}
        onAnswer={(right) => {
          if (!retry) {
            if (!right) setMissed((m) => [...m, q]);
            api.kanjiAnswer(q.key, right).catch(() => setFailed(true));
          }
          if (!right) {
            const next = queue.slice();
            next.splice(retryAt(index, queue.length), 0, { q, retry: true });
            setQueue(next);
          }
          setIndex(index + 1);
        }}
      />
    </div>
  );
}
