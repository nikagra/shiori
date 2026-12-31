import { useEffect, useState } from 'react';
import { api } from '../api';
import { ListeningCard, useListeningToday } from '../components/ListeningToday';
import { ListeningStatsCard } from '../components/ListeningStats';
import { ListeningExamCard } from '../components/ListeningExamCard';
import { AddFromFile, addedSaying } from '../components/AddFromFile';
import { DangerButton, Notice, plural } from '../components/ui';
import { LISTENING_LEVELS, parseListeningFile, type ListeningLevel, type ListeningTestSummary, type ListeningToday } from '../../shared/listening';

// The Listening tab (#/listening; shared/listening.ts): today's questions,
// the exam every two weeks, what catches you, the practice tests by level with how you've done, and
// adding tests from a file made from a video's captions.

export function Listening() {
  const [version, setVersion] = useState(0);
  const day = useListeningToday(version);
  const [tests, setTests] = useState<ListeningTestSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => api.listeningTests().then(setTests, (e: Error) => setError(e.message));
  const changed = () => {
    setVersion((v) => v + 1);
    void load();
  };
  useEffect(() => {
    void load();
  }, []);

  if (error) return <Notice kind="error">Could not load: {error}</Notice>;
  if (!tests) return <p className="muted">Loading…</p>;

  return (
    <div className="stack">
      <h1>Listening</h1>
      <p className="muted small">JLPT practice tests, a few questions a day. Each question plays once, as in the exam.</p>
      {day && day.total > 0 && <ListeningCard day={day} />}
      {day && day.levels.length > 1 && <DayLevel day={day} onChanged={changed} />}
      {day && day.total > 0 && <ListeningExamCard version={version} />}
      <ListeningStatsCard version={version} />
      {tests.length === 0 && (
        <Notice>
          <p data-testid="listening-empty">No tests yet. Add a file made from a practice test video below.</p>
        </Notice>
      )}
      {LISTENING_LEVELS.filter((level) => tests.some((t) => t.level === level)).map((level) => (
        <section key={level} className="card stack stack--tight" aria-label={level}>
          <h2>{level}</h2>
          <ul className="plain-list stack stack--tight">
            {tests
              .filter((t) => t.level === level)
              .map((t) => (
                <TestRow key={t.id} test={t} onDeleted={changed} />
              ))}
          </ul>
        </section>
      ))}
      <AddTests onAdded={changed} />
    </div>
  );
}

/** Which level the day's questions come from: one, or all of them. */
function DayLevel({ day, onChanged }: { day: ListeningToday; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const choose = (level: ListeningLevel | null | 'auto') =>
    api.setListeningLevel(level).then(
      () => {
        setError(null);
        onChanged();
      },
      (e: Error) => setError(e.message),
    );
  // Auto: the hardest level with questions left, which moves on by itself once it's done.
  const choices: [ListeningLevel | null | 'auto', string][] = [['auto', day.chosen || !day.level ? 'Auto' : `Auto (${day.level})`], ...day.levels.map((l): [ListeningLevel, string] => [l, l]), [null, 'All']];
  const pressed = (level: ListeningLevel | null | 'auto') => (level === 'auto' ? !day.chosen : day.chosen && day.level === level);
  return (
    <div className="stack stack--tight">
      <span className="muted small">Questions of the day from</span>
      <div className="segmented" role="group" aria-label="Questions of the day from" data-testid="listening-level">
        {choices.map(([level, label]) => (
          <button key={label} type="button" className={pressed(level) ? 'is-active' : ''} aria-pressed={pressed(level)} onClick={() => void choose(level)}>
            {label}
          </button>
        ))}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
    </div>
  );
}

function TestRow({ test, onDeleted }: { test: ListeningTestSummary; onDeleted: () => void }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="stack stack--tight" data-testid="listening-test">
      <span>
        <a href={`https://www.youtube.com/watch?v=${test.videoId}`} target="_blank" rel="noreferrer">
          {test.title}
        </a>
        <br />
        <span className="muted small">
          {test.answered} of {plural(test.questions, 'question')} answered
          {test.answered > 0 && `, ${test.right} right`}
        </span>
      </span>
      <span>
        <DangerButton
          confirm={`Delete “${test.title}” and your answers to it?`}
          onConfirm={() => api.deleteListeningTest(test.id).then(onDeleted, (e: Error) => setError(e.message))}
        >
          Delete test
        </DangerButton>
      </span>
      {error && <Notice kind="error">{error}</Notice>}
    </li>
  );
}

/** A file of one or more tests; a test whose video is already here is updated, keeping your answers. */
function AddTests({ onAdded }: { onAdded: () => void }) {
  return (
    <AddFromFile
      title="Add tests"
      label="Test file"
      testId="listening"
      parse={(text) => {
        const { tests, problems } = parseListeningFile(text);
        return { items: tests, problems };
      }}
      send={async (tests) => {
        const r = await api.saveListeningTests(tests);
        onAdded();
        return addedSaying(r, (n) => plural(n, 'test'));
      }}
    >
      A JSON file with a test's video, its questions' times and answers, and what was said. Adding a test again updates it and keeps your answers.
    </AddFromFile>
  );
}
