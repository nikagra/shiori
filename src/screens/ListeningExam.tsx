import { useEffect, useState } from 'react';
import { api } from '../api';
import { listeningExamHref, navigate } from '../nav';
import { useYouTubeSegment, VideoFrame } from '../components/YouTubeSegment';
import { examScore } from '../components/ListeningExamCard';
import { BackLink, Notice, plural, SaveStatus } from '../components/ui';
import { QuestionCard } from './ListeningSession';
import { EXAM_ANSWER_TIME, LISTENING_PARTS, type ListeningExam, type ListeningExamTest } from '../../shared/listening';

// The exam (#/listening/exam; Mikita, 22 Dec: a whole section timed, every
// two weeks or so; 30 Dec, a test not heard yet): every question of a test
// in a row, each played once, then a few seconds to pick its answer, as in
// the JLPT. The score by part at the end (#/listening/exams/:id), then the
// answers gone through one by one, as the day's questions are.

type Loaded = { exam: ListeningExam } | { next: ListeningExamTest | null };

/** The exam going on, or the start of the next. */
export function ListeningExamRun() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    api.listeningExams().then(
      (s) => (s.going ? api.listeningExam(s.going.id).then((exam) => setLoaded({ exam })) : setLoaded({ next: s.next })),
      (e: Error) => setError(e.message),
    );
  }, []);

  if (error) return <Notice kind="error">Could not load: {error}</Notice>;
  if (!loaded) return <p className="muted">Loading…</p>;

  if ('exam' in loaded) return <ExamQuestions exam={loaded.exam} />;
  const { next } = loaded;
  const start = () => {
    if (!next || starting) return;
    setStarting(true);
    api.startListeningExam(next.testId).then(
      (exam) => setLoaded({ exam }),
      (e: Error) => {
        setError(e.message);
        setStarting(false);
      },
    );
  };
  return (
    <div className="stack">
      <BackLink href="#/listening">Listening</BackLink>
      <h1>Exam</h1>
      {next ? (
        <section className="card stack" aria-label="The exam">
          <p>
            {next.level} · {next.title}: {plural(next.questions, 'question')}, about {next.minutes} minutes.
          </p>
          <p className="small">
            Each question plays once, then you have a few seconds to pick your answer ({EXAM_ANSWER_TIME[1]} in parts 1-2, {EXAM_ANSWER_TIME[3]} in parts 3-4). When the time runs
            out, it counts as no answer and the next question plays. You see your score at the end, then go through the answers.
          </p>
          <p className="muted small">Leaving partway keeps your place: the exam goes on from the question you were on, which plays again.</p>
          <button className="button button--primary button--wide" onClick={start} disabled={starting} data-testid="listening-exam-begin">
            Start the exam
          </button>
        </section>
      ) : (
        <Notice>
          <p data-testid="listening-exam-none">No test you haven't heard. Add one on the Listening tab.</p>
        </Notice>
      )}
    </div>
  );
}

type Step = 'listen' | 'pick';

/** The exam's questions in a row, from the first not answered. */
function ExamQuestions({ exam }: { exam: ListeningExam }) {
  const [at, setAt] = useState(() => {
    const first = exam.questions.findIndex((q) => !q.answered);
    return first < 0 ? exam.questions.length : first;
  });
  const [step, setStep] = useState<Step>('listen');
  /** The first question waits for a tap (a phone plays only after one); the rest play by themselves. */
  const [tapped, setTapped] = useState(false);
  const [sending, setSending] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const question = exam.questions[at];
  const home = question ? { start: question.start, end: question.end } : { start: 0, end: 0 };
  const player = useYouTubeSegment(exam.questions[0].videoId, home, step === 'listen', () => setStep('pick'));
  // The time stops while an answer is sent, and after one that failed: then you pick, or go on without one.
  const left = useCountdown(step === 'pick' && !sending && !saveError && question ? EXAM_ANSWER_TIME[question.part] : null, at);
  const [ending, setEnding] = useState(false);
  const end = () => {
    if (ending) return;
    setEnding(true);
    player.stop();
    api.finishListeningExam(exam.id).then(
      () => navigate(listeningExamHref(exam.id)),
      (e: Error) => {
        setEnding(false);
        setSaveError(e.message);
      },
    );
  };

  // Past the last question (or none left after the test's file changed): the exam ends there.
  useEffect(() => {
    if (!question) end();
  }, [question]);

  // Each question after the first plays as soon as the last is answered.
  useEffect(() => {
    if (question && tapped && step === 'listen' && player.status === 'ready') player.play(question.start, question.end);
    // Once a question, when the player is ready.
  }, [at, tapped, player.status === 'ready']);

  const send = (picked: number | null) => {
    if (!question || sending) return;
    setSending(true);
    setSaveError(null);
    api.answerListeningExam(exam.id, question.id, picked).then(
      () => {
        setSending(false);
        setStep('listen');
        setAt((n) => n + 1);
      },
      (e: Error) => {
        setSending(false);
        setSaveError(e.message);
      },
    );
  };

  useEffect(() => {
    if (left === 0) send(null);
  }, [left]);

  if (!question) return <p className="muted">Finishing…</p>;
  const part = LISTENING_PARTS[question.part];
  const options = Array.from({ length: question.options }, (_, i) => i + 1);

  return (
    <div className="stack">
      <BackLink href="#/listening">Listening</BackLink>
      <header className="row row--between">
        <h1>Exam</h1>
        <span className="muted small" data-testid="listening-exam-position">
          {at + 1} of {exam.questions.length}
        </span>
      </header>
      <section className="card stack" aria-label="Question" data-testid="listening-exam-question">
        <p className="muted small">
          {exam.level} · {exam.title} · <span lang="ja">問題{question.part}</span> ({part.en}) · {question.number}
        </p>
        <VideoFrame host={player.host} />
        {player.status === 'error' && <Notice kind="error">The video could not load. Check the connection, or that the video is still on YouTube.</Notice>}
        {step === 'listen' &&
          (!tapped ? (
            <button
              className="button button--primary button--wide"
              onClick={() => {
                setTapped(true);
                player.play(question.start, question.end);
              }}
              disabled={player.status !== 'ready'}
              data-testid="listening-exam-play"
            >
              {player.status === 'loading' ? 'Loading the video…' : 'Listen'}
            </button>
          ) : (
            <>
              <p className="small">{part.hint}</p>
              {player.status === 'ready' && (
                // A phone that won't play by itself: a tap plays it.
                <button className="button button--wide" onClick={() => player.play(question.start, question.end)} data-testid="listening-exam-play">
                  Listen
                </button>
              )}
              {player.stalled && <p className="muted small">If nothing plays, tap the video once.</p>}
            </>
          ))}
        {step === 'pick' && (
          <>
            <p data-testid="listening-exam-left">
              Your answer: {left ?? EXAM_ANSWER_TIME[question.part]} s left
            </p>
            <div className="listening-options" role="group" aria-label="Answers">
              {options.map((n) => (
                <button key={n} className="button" onClick={() => send(n)} disabled={sending} data-testid={`listening-exam-pick-${n}`}>
                  {n}
                </button>
              ))}
            </div>
          </>
        )}
        {step === 'pick' && saveError && (
          <button className="button" onClick={() => send(null)} disabled={sending} data-testid="listening-exam-no-answer">
            Go on without an answer
          </button>
        )}
        <SaveStatus sending={sending} error={saveError} />
      </section>
      {/* The way out when the video won't play, or you stop: the questions not reached stay unheard. */}
      <button className="link-button small" onClick={end} disabled={ending} data-testid="listening-exam-end">
        End the exam here
      </button>
    </div>
  );
}

/** Seconds left of `seconds` (null: not counting), counted again for each `key`; 0 once the time is up. */
function useCountdown(seconds: number | null, key: unknown): number | null {
  const [left, setLeft] = useState<number | null>(seconds);
  useEffect(() => {
    if (seconds === null) return setLeft(null);
    setLeft(seconds);
    const started = Date.now();
    const timer = window.setInterval(() => {
      const now = Math.max(0, seconds - Math.floor((Date.now() - started) / 1000));
      setLeft(now);
      if (now === 0) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [seconds, key]);
  return left;
}

/** An exam's score, by part, then its answers to go through. */
export function ListeningExamResults({ id }: { id: number }) {
  const [exam, setExam] = useState<ListeningExam | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.listeningExam(id).then(setExam, (e: Error) => setError(e.message));
  }, [id]);
  if (error) return <Notice kind="error">Could not load: {error}</Notice>;
  if (!exam) return <p className="muted">Loading…</p>;
  if (!exam.finishedAt) {
    return (
      <div className="stack">
        <BackLink href="#/listening">Listening</BackLink>
        <h1>Exam</h1>
        <a className="button button--primary button--wide" href={listeningExamHref()}>
          Go on with the exam
        </a>
      </div>
    );
  }
  // No answer in time is wrong where the answer is known; the rest are to tell.
  const unanswered = exam.questions.filter((q) => q.answered && q.examPicked === null && q.answer !== null).length;
  const notReached = exam.questions.filter((q) => !q.answered).length;
  return (
    <div className="stack">
      <BackLink href="#/listening">Listening</BackLink>
      <h1>Exam</h1>
      <p className="muted small">
        {exam.level} · {exam.title} · {new Date(exam.finishedAt).toLocaleDateString()}
      </p>
      <section className="card stack stack--tight" aria-label="Score">
        <h2 data-testid="listening-exam-score">{examScore(exam.parts)}</h2>
        <ul className="plain-list listening-stats">
          {exam.parts.map((p) => (
            <li key={p.part} data-testid="listening-exam-part">
              <span>
                <span lang="ja">問題{p.part}</span> {LISTENING_PARTS[p.part].en}
              </span>
              <span>
                {p.known > 0 && (
                  <strong>
                    {p.right} of {p.known}
                  </strong>
                )}
                {p.unknown > 0 && <span className="muted small"> {p.unknown} to tell</span>}
              </span>
            </li>
          ))}
        </ul>
        {unanswered > 0 && <p className="muted small">{plural(unanswered, 'question')} with no answer in time: counted as wrong.</p>}
        {notReached > 0 && <p className="muted small">The exam ended before {plural(notReached, 'question')}: counted as wrong, and they're still to hear.</p>}
        {exam.parts.some((p) => p.unknown > 0) && <p className="muted small">The test file doesn't know some answers: going through them, you tell each from the video.</p>}
      </section>
      <a className="button button--primary button--wide" href={listeningExamHref(exam.id, true)} data-testid="listening-exam-review">
        Go through the answers
      </a>
    </div>
  );
}

/** Going through an exam's answers, a question at a time, as the day's questions (one with no answer in time is heard and answered now). */
export function ListeningExamReview({ id }: { id: number }) {
  const [exam, setExam] = useState<ListeningExam | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  useEffect(() => {
    api.listeningExam(id).then(setExam, (e: Error) => setError(e.message));
  }, [id]);
  if (error) return <Notice kind="error">Could not load: {error}</Notice>;
  if (!exam) return <p className="muted">Loading…</p>;
  const question = exam.questions[at];
  return (
    <div className="stack">
      <BackLink href={listeningExamHref(exam.id)}>Score</BackLink>
      <header className="row row--between">
        <h1>Exam answers</h1>
        <span className="muted small">
          {Math.min(at + 1, exam.questions.length)} of {exam.questions.length}
        </span>
      </header>
      {question ? (
        <QuestionCard key={question.id} question={question} onNext={() => setAt((n) => n + 1)} />
      ) : (
        <>
          <Notice kind="success">
            <p data-testid="listening-exam-reviewed">Every answer gone through.</p>
          </Notice>
          <a className="button button--primary" href={listeningExamHref(exam.id)}>
            Back to the score
          </a>
        </>
      )}
    </div>
  );
}
