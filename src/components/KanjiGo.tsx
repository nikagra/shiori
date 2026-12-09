import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../api';
import { KanjiQuestion, type TestKanjiPlace } from './KanjiQuestion';
import { Notice, plural, Progress } from './ui';
import { kanjiHref } from '../nav';
import { retryAt } from '../../shared/pageSession';
import { KIND_LABELS, type Question } from '../../shared/kanjiTest';

// A go through kanji questions, shared by test practice and a batch's check:
// a miss comes back after a few others until it's right, and only the first
// answer counts.

/** A go in progress: the questions in order (a miss comes back as a retry), and how far you are. */
export interface Go {
  queue: { q: Question; retry: boolean }[];
  index: number;
  missed: Question[];
}

export const newGo = (questions: Question[]): Go => ({ queue: questions.map((q) => ({ q, retry: false })), index: 0, missed: [] });
/** Questions asked the first time (not retries), between two places in the go. */
export const firstTimes = (go: Go, from = 0, to = go.queue.length) => go.queue.slice(from, to).filter((x) => !x.retry).length;

/**
 * One go through the questions: a miss comes back after a few others until
 * it's right; only the first answer counts. At the end, what was missed, by
 * kanji, to go through again.
 */
export function KanjiGo({
  go,
  save,
  record = true,
  test,
  title,
  endLabel,
  finished,
  onFinish,
  onEnd,
}: {
  go: Go;
  /** Keeps the go after each answer, so it can carry on later (test practice). */
  save?: (go: Go) => void;
  /** Records each first answer for Weakest first (test practice). A batch's check doesn't. Default true. */
  record?: boolean;
  test: TestKanjiPlace;
  title: string;
  /** The button back from the end. */
  endLabel: string;
  /** Shown at the end when every question was answered (not ended early). */
  finished?: ReactNode;
  /** Called once when every question has been answered (each right in the end). */
  onFinish?: () => void;
  onEnd: (again: Question[]) => void;
}) {
  const [{ queue, index, missed }, setGo] = useState(go);
  const [failed, setFailed] = useState(false);
  const [endedEarly, setEndedEarly] = useState(false);
  const update = (next: Go) => {
    setGo(next);
    save?.(next);
    if (next.index >= next.queue.length) onFinish?.();
  };
  // Starting a go (or carrying on with one) keeps it; finishing forgets it.
  useEffect(() => {
    save?.(go);
  }, []);

  if (index >= queue.length) {
    const byKanji = new Map<string, number>();
    for (const q of missed) for (const k of q.kanji) byKanji.set(k, (byKanji.get(k) ?? 0) + 1);
    return (
      <div className="stack">
        <h1>{title}</h1>
        {!endedEarly && finished}
        <Notice kind={missed.length ? 'info' : 'success'}>
          {missed.length ? `Done. You missed ${plural(missed.length, 'question')} the first time.` : `Done, all ${plural(firstTimes({ queue, index, missed }), 'question')} right the first time.`}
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
          {endLabel}
        </button>
      </div>
    );
  }

  const { q, retry } = queue[index];
  const current = { queue, index, missed };
  return (
    <div className="stack">
      <div className="row row--between">
        <span className="small muted">
          {KIND_LABELS[q.kind]}
          {retry && ' · again'}
        </span>
        <button type="button" className="link-button small" onClick={() => {
            setEndedEarly(true);
            setGo({ ...current, index: queue.length });
          }}>
          End
        </button>
      </div>
      <Progress done={firstTimes(current, 0, index)} total={firstTimes(current)} />
      <KanjiQuestion
        key={`${index}:${q.key}`}
        question={q}
        test={test}
        onAnswer={(right) => {
          if (!retry && record) api.kanjiAnswer(q.key, right).catch(() => setFailed(true));
          const next = queue.slice();
          if (!right) next.splice(retryAt(index, queue.length), 0, { q, retry: true });
          update({ queue: next, index: index + 1, missed: !retry && !right ? [...missed, q] : missed });
        }}
      />
    </div>
  );
}
