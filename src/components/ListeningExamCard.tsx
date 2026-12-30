import { useEffect, useState } from 'react';
import { api } from '../api';
import { listeningExamHref } from '../nav';
import { Notice, plural } from './ui';
import { EXAM_EVERY_DAYS, type ListeningExamPart, type ListeningExams } from '../../shared/listening';

// The exam on the Listening tab (Mikita, 22 Dec: a whole section timed, every
// two weeks or so; 30 Dec, a test not heard yet): the one going on, or the
// next with when it's due, and the exams taken with their scores.

/** "18 of 25 right, 3 to tell", from an exam's parts. */
export function examScore(parts: readonly ListeningExamPart[]): string {
  const right = parts.reduce((n, p) => n + p.right, 0);
  const known = parts.reduce((n, p) => n + p.known, 0);
  const unknown = parts.reduce((n, p) => n + p.unknown, 0);
  return `${right} of ${known} right${unknown ? `, ${unknown} to tell` : ''}`;
}

export function ListeningExamCard({ version }: { version: number }) {
  const [exams, setExams] = useState<ListeningExams | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.listeningExams().then(setExams, (e: Error) => setError(e.message));
  }, [version]);
  if (error) return <Notice kind="error">Could not load the exam: {error}</Notice>;
  if (!exams) return null;
  const { going, next, dueIn, taken } = exams;
  return (
    <section className="card stack stack--tight" aria-label="Exam" data-testid="listening-exam-card">
      <h2>Exam</h2>
      <p className="muted small">Every {EXAM_EVERY_DAYS} days, a whole test you haven't heard, as in the JLPT: each question once, then a few seconds to answer.</p>
      {going ? (
        <a className="button button--primary button--wide" href={listeningExamHref()} data-testid="listening-exam-go-on">
          Go on with the exam: {going.title}
        </a>
      ) : next ? (
        <>
          {dueIn > 0 && <p data-testid="listening-exam-due-in">Next exam in {plural(dueIn, 'day')}.</p>}
          <a className={`button button--wide${dueIn > 0 ? '' : ' button--primary'}`} href={listeningExamHref()} data-testid="listening-exam-start">
            {dueIn > 0 ? 'Take it now' : 'Take the exam'}: {next.title}, {plural(next.questions, 'question')}, about {next.minutes} min
          </a>
        </>
      ) : (
        <p data-testid="listening-exam-none">Add a test you haven't heard yet to take the exam.</p>
      )}
      {taken.length > 0 && (
        <ul className="plain-list stack stack--tight" data-testid="listening-exams-taken">
          {taken.map((e) => (
            <li key={e.id}>
              <a href={listeningExamHref(e.id)}>
                {new Date(e.finishedAt!).toLocaleDateString()} · {e.level} {e.title}
              </a>
              <br />
              <span className="muted small">{examScore(e.parts)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
