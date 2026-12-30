import { useEffect, useState } from 'react';
import { api } from '../api';
import { useYouTubeSegment, VideoFrame } from '../components/YouTubeSegment';
import { ListeningStreak } from '../components/ListeningToday';
import { FixAnswer, ListeningNotesView } from '../components/ListeningNotes';
import { ListeningWords } from '../components/ListeningWords';
import { BackLink, Notice, plural, SaveStatus, useKeys } from '../components/ui';
import { clock, LISTENING_PARTS, notesFit, revealEnd, SLOWER, TRAP_KINDS, type TrapKind, LISTENING_PER_DAY, type ListeningQuestion, type ListeningResult, type ListeningToday } from '../../shared/listening';

// Today's listening (#/listening/go; shared/listening.ts): a few questions of
// the practice tests, each played once, as in the exam (Mikita, 22 Dec: even
// N5 is hard on one listen). Pick an answer, then see the right one and read
// what was said, and listen again, slower if you like.


export function ListeningSession({ more, trap }: { more: number; trap: TrapKind | null }) {
  const [day, setDay] = useState<ListeningToday | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const [done, setDone] = useState<string[]>([]);
  /** Rounds of "3 more" asked for on this screen: each loads that many beyond the day's, which are done by then. */
  const [round, setRound] = useState(0);

  useEffect(() => {
    setDay(null);
    setAt(0);
    setRight(0);
    api.listeningToday(round > 0 ? LISTENING_PER_DAY : more, trap).then(setDay, (e: Error) => setError(e.message));
  }, [more, trap, round]);

  if (error) return <Notice kind="error">Could not load: {error}</Notice>;
  if (!day) return <p className="muted">Loading…</p>;

  const question = day.questions[at];
  if (!question) {
    const streakAnswers = [...day.answeredAt, ...done];
    return (
      <div className="stack">
        <BackLink href="#/listening">Listening</BackLink>
        <h1>Listening</h1>
        <Notice kind="success">
          <p data-testid="listening-done">
            {day.questions.length > 0
              ? `Done: ${right} of ${plural(day.questions.length, 'question')} right.`
              : trap
                ? `Every question with “${TRAP_KINDS[trap]}” is answered.`
                : day.left > 0
                ? 'Today’s questions are done.'
                : day.leftAll > 0
                  ? `Every ${day.level ?? ''} question is answered. Choose another level on the Listening tab.`
                  : day.total > 0
                  ? 'Every question of your tests is answered. Add another test.'
                  : 'No tests yet. Add one on the Listening tab.'}
          </p>
          <ListeningStreak answeredAt={streakAnswers} />
        </Notice>
        {day.left - day.questions.filter((q) => q.picked === null).length > 0 && (
          <button className="button" onClick={() => setRound((r) => r + 1)} data-testid="listening-more">
            {LISTENING_PER_DAY} more
          </button>
        )}
        <a className="button button--primary" href="#/">
          Back to Today
        </a>
      </div>
    );
  }

  return (
    <div className="stack">
      <BackLink href="#/listening">Listening</BackLink>
      <header className="row row--between">
        <h1>{trap ? `Listening: ${TRAP_KINDS[trap]}` : 'Listening'}</h1>
        <span className="muted small" data-testid="listening-position">
          {at + 1} of {day.questions.length}
        </span>
      </header>
      <QuestionCard
        key={question.id}
        question={question}
        onNext={(correct) => {
          if (correct) setRight((n) => n + 1);
          // One answered before (only its right answer was told now) isn't a new answer today.
          if (question.picked !== null) return setAt((n) => n + 1);
          setDone((d) => [...d, new Date().toISOString()]);
          setAt((n) => n + 1);
        }}
      />
    </div>
  );
}

type Step = 'listen' | 'pick' | 'result';

export function QuestionCard({ question, onNext }: { question: ListeningQuestion; onNext: (correct: boolean) => void }) {
  // Answered before, its right answer not told yet: straight to telling it.
  const [step, setStep] = useState<Step>(question.picked === null ? 'listen' : 'result');
  const [result, setResult] = useState<ListeningResult | null>(null);
  const [sending, setSending] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Where the question ends: moved by "Too early / Too late". */
  const [end, setEnd] = useState(question.end);
  // A tap on the video plays the question only before it's heard: after, it just plays on (to the answer the video shows).
  const player = useYouTubeSegment(question.videoId, { start: question.start, end }, step === 'listen', () => setStep((s) => (s === 'listen' ? 'pick' : s)));
  const part = LISTENING_PARTS[question.part];
  const options = Array.from({ length: question.options }, (_, i) => i + 1);

  const listen = () => player.play(question.start, end);
  const send = async (call: () => Promise<ListeningResult>) => {
    if (sending) return;
    setSending(true);
    setSaveError(null);
    try {
      setResult(await call());
      setStep('result');
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSending(false);
    }
  };
  const pick = (n: number) => void send(() => api.answerListening(question.id, n));
  const tell = (n: number) => void send(() => api.setListeningAnswer(question.id, n));
  const fix = (n: number) => void send(() => api.setListeningAnswer(question.id, n, true));
  // The answer kept from before (sending it again changes nothing), for its transcript.
  useEffect(() => {
    if (question.picked !== null) void send(() => api.answerListening(question.id, question.picked!));
    // Once, for this question.
  }, []);

  useKeys(
    Object.fromEntries([
      ['Space', () => step === 'listen' && player.status === 'ready' && listen()],
      ...options.map((n) => [String(n), () => (sending ? undefined : step === 'pick' ? pick(n) : step === 'result' && result?.answer === null ? tell(n) : undefined)]),
      ['Enter', () => step === 'result' && result?.answer !== null && onNext(result!.correct === true)],
    ]),
  );

  return (
    <section className="card stack" aria-label="Question" data-testid="listening-question">
      <p className="muted small">
        {question.level} · {question.testTitle} · <span lang="ja">問題{question.part}</span> ({part.en}) · {question.number}
      </p>
      <VideoFrame host={player.host} />
      {player.status === 'error' && <Notice kind="error">The video could not load. Check the connection, or that the video is still on YouTube.</Notice>}

      {step === 'listen' && (
        <>
          <p className="small">{part.hint} You hear it once.</p>
          <button className="button button--primary button--wide" onClick={listen} disabled={player.status !== 'ready'} data-testid="listening-play">
            {player.status === 'loading' ? 'Loading the video…' : player.status === 'playing' ? 'Listening…' : 'Listen'}
          </button>
          {player.stalled && <p className="muted small">If nothing plays, tap the video once.</p>}
          {player.paused && <p className="muted small" data-testid="listening-paused">Paused. Tap the video to go on: it stops by itself at the end of the question.</p>}
        </>
      )}

      {step === 'pick' && (
        <>
          <EndNudge
            questionId={question.id}
            end={end}
            disabled={player.status === 'playing'}
            // Cut short: hear the rest now, as part of the one listen.
            onMoved={(to, from) => {
              setEnd(to);
              if (to > from) player.play(from, to);
            }}
          />
          <p>Your answer:</p>
          <div className="listening-options" role="group" aria-label="Answers">
            {options.map((n) => (
              <button key={n} className="button" onClick={() => pick(n)} disabled={sending} data-testid={`listening-pick-${n}`}>
                {n}
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'result' && result && (
        <Result
          question={question}
          result={result}
          onTell={tell}
          onFix={fix}
          onHearKey={(from, to, rate) => player.play(from, to, rate)}
          sending={sending}
          onShowAnswer={() => player.play(end, revealEnd(end, question.nextStart))}
          onAgain={(rate) => player.play(question.start, end, rate)}
          onStop={player.stop}
          playing={player.status === 'playing'}
        />
      )}
      {step === 'result' && result && <EndNudge questionId={question.id} end={end} disabled={player.status === 'playing'} onMoved={setEnd} />}
      <SaveStatus sending={sending} error={saveError} />

      {step === 'result' && result && result.answer !== null && (
        <button className="button button--primary button--wide" onClick={() => onNext(result.correct === true)} data-testid="listening-next">
          Next
        </button>
      )}
    </section>
  );
}

function Result({
  question,
  result,
  sending,
  playing,
  onTell,
  onFix,
  onHearKey,
  onShowAnswer,
  onAgain,
  onStop,
}: {
  question: ListeningQuestion;
  result: ListeningResult;
  sending: boolean;
  playing: boolean;
  onTell: (n: number) => void;
  onFix: (n: number) => void;
  onHearKey: (start: number, end: number, rate: number) => void;
  onShowAnswer: () => void;
  onAgain: (rate: number) => void;
  onStop: () => void;
}) {
  const options = Array.from({ length: question.options }, (_, i) => i + 1);
  return (
    <div className="stack stack--tight">
      {result.answer === null ? (
        <>
          <p data-testid="listening-ask-answer">You picked {result.picked}. Which answer does the video show?</p>
          <button className="button" onClick={onShowAnswer} disabled={playing} data-testid="listening-show-answer">
            Show it in the video
          </button>
          <div className="listening-options" role="group" aria-label="The right answer">
            {options.map((n) => (
              <button key={n} className="button" onClick={() => onTell(n)} disabled={sending} data-testid={`listening-tell-${n}`}>
                {n}
              </button>
            ))}
          </div>
        </>
      ) : result.correct ? (
        <Notice kind="success">
          <p data-testid="listening-result">Right: {result.answer}.</p>
        </Notice>
      ) : (
        <Notice kind="error">
          <p data-testid="listening-result">
            You picked {result.picked}. The answer is {result.answer}.
          </p>
        </Notice>
      )}

      <div className="row">
        {playing && (
          <button className="button" onClick={onStop} data-testid="listening-stop">
            Stop
          </button>
        )}
        <button className="button" onClick={() => onAgain(1)} disabled={playing} data-testid="listening-again">
          Listen again
        </button>
        <button className="button" onClick={() => onAgain(SLOWER)} disabled={playing} data-testid="listening-slower">
          Slower
        </button>
        {result.answer !== null && (
          <button className="button" onClick={onShowAnswer} disabled={playing} data-testid="listening-answer-video">
            Answer in the video
          </button>
        )}
      </div>

      {result.answer !== null && <FixAnswer options={question.options} answer={result.answer} sending={sending} onFix={onFix} />}
      {result.answer !== null && result.notes && notesFit(result.notes, result.answer) && <ListeningNotesView notes={result.notes} playing={playing} onHearKey={onHearKey} />}

      {result.notes && result.answer !== null && notesFit(result.notes, result.answer) && result.transcript && <h3>What was said</h3>}
      {result.transcript ? (
        <div className="listening-transcript" lang="ja" data-testid="listening-transcript">
          {result.transcript.split('\n').map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      ) : (
        <p className="muted small">No transcript for this question.</p>
      )}
      <ListeningWords questionId={question.id} />
    </div>
  );
}

/** How far "Too early / Too late" moves a question's end. */
const NUDGE = 2;

/**
 * The question's times come from captions and can be a little off: moves its
 * end by two seconds and keeps it, for every later listen.
 */
function EndNudge({ questionId, end, disabled, onMoved }: { questionId: number; end: number; disabled: boolean; onMoved: (to: number, from: number) => void }) {
  const [moved, setMoved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const move = (by: number) => {
    if (saving) return;
    setSaving(true);
    api
      .setListeningEnd(questionId, end + by)
      .then(
        (r) => {
          setMoved(true);
          setError(null);
          onMoved(r.end, end);
        },
        (e: Error) => setError(e.message),
      )
      .finally(() => setSaving(false));
  };
  return (
    <p className="row small muted" data-testid="listening-end-nudge">
      <span>Stopped in the wrong place?</span>
      <button className="link-button" onClick={() => move(NUDGE)} disabled={disabled || saving} data-testid="listening-end-later">
        Too early
      </button>
      <button className="link-button" onClick={() => move(-NUDGE)} disabled={disabled || saving} data-testid="listening-end-earlier">
        Too late
      </button>
      {moved && <span data-testid="listening-end-now">Now ends at {clock(end)}.</span>}
      {error && <span role="alert">{error}</span>}
    </p>
  );
}
