import { useEffect, useState } from 'react';
import { api } from '../api';
import { DrawingPad } from '../components/DrawingPad';
import { HookField } from '../components/HookEditor';
import { KanjiFacts } from '../components/KanjiFacts';
import { KanjiGo, newGo, type Go } from '../components/KanjiGo';
import { StrokeOrder } from '../components/StrokeOrder';
import { Notice, plural, SpeakButton, Written } from '../components/ui';
import { batchHref, lessonHref } from '../nav';
import { checkQuestions, lessonHeading, lessonName, type BatchData, type BatchKanji } from '../../shared/kanjiCourse';
import { orderQuestions } from '../../shared/kanjiTest';

// One batch of a lesson (#/kanji-lessons/5/batches/2; phase 2 of the kanji
// learning path, Mikita, 8 Dec): each kanji introduced in turn (strokes, the
// readings your words use, those words, your hook, a trace and a write from
// memory), then a check that makes you produce them. When every question of
// the check has been right once, the batch's kanji are introduced.

// `full`: the whole check, not a go through the ones you missed; only a full
// check, answered to the end, marks the batch introduced.
type Step = { at: 'intro'; index: number } | { at: 'check'; go: Go; round: number; full: boolean };

export function KanjiBatch({ lessonId, number }: { lessonId: number; number: number }) {
  const [data, setData] = useState<BatchData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>({ at: 'intro', index: 0 });
  const [saved, setSaved] = useState<'saving' | 'saved' | 'failed' | null>(null);
  // Hooks saved during the batch, so going Back shows them.
  const [hooks, setHooks] = useState<Record<string, string | null>>({});

  useEffect(() => {
    api.kanjiBatch(lessonId, number).then(setData, (e: Error) => setError(e.message));
  }, [lessonId, number]);
  // Each kanji (and the check) starts at the top, as a new screen would
  // (Mikita, 11 Dec: Next kanji kept the scroll, at the trace pad).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step.at, step.at === 'intro' ? step.index : step.round]);

  const back = (
    <a href={lessonHref(lessonId)} className="link-button link-button--back">
      ‹ {data ? lessonHeading(data.lesson) : 'Lesson'}
    </a>
  );
  if (!data) return <div className="stack">{back}{error ? <Notice kind="error">{error}</Notice> : <p className="muted">Loading…</p>}</div>;

  const literals = data.kanji.map((k) => k.literal);
  const startCheck = (round: number) => setStep({ at: 'check', go: newGo(checkQuestions(data.words, data.kanji, Math.random)), round, full: true });
  const markIntroduced = () => {
    setSaved('saving');
    api.setKanjiIntroduced(literals, true).then(
      () => setSaved('saved'),
      () => setSaved('failed'),
    );
  };

  if (step.at === 'check') {
    const next = number < data.batches ? batchHref(lessonId, number + 1) : null;
    return (
      <KanjiGo
        key={step.round}
        go={step.go}
        test={new Map(literals.map((k) => [k, { note: `Batch ${number}`, later: false }]))}
        record={false}
        title={step.full ? `Batch ${number} check` : `Batch ${number}: the missed ones`}
        endLabel={`Back to ${lessonName(data.lesson.label)}`}
        onFinish={step.full ? markIntroduced : undefined}
        finished={
          <>
            {!step.full ? null : saved === 'failed' ? (
              <Notice kind="error">
                Couldn't save that the batch is introduced. Check your connection.{' '}
                <button type="button" className="link-button" onClick={markIntroduced}>
                  Try again
                </button>
              </Notice>
            ) : (
              <p data-testid="batch-done">
                <span lang="ja">{literals.join(' ')}</span> {saved === 'saved' ? 'are introduced.' : '…'}
              </p>
            )}
            {next && step.full && (
              <a className="button button--primary button--wide" href={next}>
                Next batch
              </a>
            )}
          </>
        }
        onEnd={(again) => {
          if (again.length) setStep({ at: 'check', go: newGo(orderQuestions(again, 'shuffled', {}, Math.random)), round: step.round + 1, full: false });
          else location.hash = lessonHref(lessonId);
        }}
      />
    );
  }

  const k = data.kanji[step.index];
  const last = step.index === data.kanji.length - 1;
  return (
    <div className="stack">
      {back}
      <p className="small muted" data-testid="batch-place">
        Batch {number} of {data.batches} · kanji {step.index + 1} of {data.kanji.length}
        {data.kanji.every((x) => x.introduced) && ' · introduced already'}
      </p>
      <KanjiIntro
        key={k.literal}
        kanji={k}
        hook={k.literal in hooks ? hooks[k.literal] : k.hook}
        onHook={(text) => setHooks({ ...hooks, [k.literal]: text })}
        words={data.words.filter((w) => w.kanji.includes(k.literal))}
      />
      <div className="row row--between">
        <button type="button" className="button" disabled={step.index === 0} onClick={() => setStep({ at: 'intro', index: step.index - 1 })}>
          Back
        </button>
        {last ? (
          <button type="button" className="button button--primary" onClick={() => startCheck(0)}>
            Check the batch
          </button>
        ) : (
          <button type="button" className="button button--primary" onClick={() => setStep({ at: 'intro', index: step.index + 1 })}>
            Next kanji
          </button>
        )}
      </div>
    </div>
  );
}

/** One kanji's introduction. Nothing here links away: you're in the middle of a batch. */
function KanjiIntro({
  kanji: k,
  hook,
  onHook,
  words,
}: {
  kanji: BatchKanji;
  hook: string | null;
  onHook: (hook: string | null) => void;
  words: BatchData['words'];
}) {
  return (
    <div className="stack">
      <section className="kanji-head" aria-label="Kanji">
        <h1 className="kanji-head__char" lang="ja">
          {k.literal}
        </h1>
        <div className="kanji-head__about stack stack--tight">
          {k.entry ? <p className="kanji-head__meanings">{k.entry.meanings.join(', ')}</p> : <Notice>This kanji isn't in the dictionary (or the kanji aren't loaded yet).</Notice>}
        </div>
      </section>

      <StrokeOrder literal={k.literal} />
      {k.entry && <KanjiFacts kanji={k.entry} partPages={[]} used={k.used.length ? k.used : undefined} linked={false} />}
      {k.used.length > 0 && <p className="small muted">In bold: the readings your words below use.</p>}

      <section className="stack stack--tight" aria-label="Words">
        <h2>
          Words with <span lang="ja">{k.literal}</span>
        </h2>
        {words.length === 0 ? (
          <p className="muted small">No words of this lesson are written with it yet. Link some to the lesson, and they show here.</p>
        ) : (
          <ul className="word-list" data-testid="intro-words">
            {words.map((w) => (
              <li key={w.id} className="word-row">
                <div className="word-row__head">
                  <span className="word-row__jp" lang="ja">
                    <span className="word-row__written">
                      <Written word={w} all />
                    </span>
                    <span className="word-row__kana">{w.kana}</span>
                  </span>
                  <span className="word-row__text">
                    <span className="word-row__meaning">{w.coreMeaning}</span>
                  </span>
                  <SpeakButton text={w.kana} label={`Play ${w.kana}`} />
                </div>
              </li>
            ))}
          </ul>
        )}
        {words.length > 0 && <p className="small muted">{plural(words.length, 'word')} from the lesson.</p>}
      </section>

      <section className="card stack stack--tight" aria-label="Memory hook">
        <HookField
          label={
            <>
              Memory hook for <span lang="ja">{k.literal}</span>
            </>
          }
          hook={hook}
          placeholder="A picture made of its parts: 休, a person resting by a tree"
          save={async (text) => {
            const saved = await api.setKanjiHook(k.literal, text);
            onHook(saved.hook);
            return 'Saved.';
          }}
        />
      </section>

      <section className="stack stack--tight" aria-label="Trace it">
        <h2>Trace it</h2>
        <p className="small muted">Follow the strokes in order over the faint copy.</p>
        <DrawingPad count={1} ghost={[k.literal]} />
      </section>
      <section className="stack stack--tight" aria-label="Write it from memory">
        <h2>Now from memory</h2>
        <DrawingPad count={1} />
      </section>
    </div>
  );
}
