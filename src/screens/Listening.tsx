import { useEffect, useState } from 'react';
import { api } from '../api';
import { ListeningCard, useListeningToday } from '../components/ListeningToday';
import { ListeningStatsCard } from '../components/ListeningStats';
import { DangerButton, Notice, plural } from '../components/ui';
import { LISTENING_LEVELS, parseListeningFile, type ListeningLevel, type ListeningTestSummary, type ListeningToday } from '../../shared/listening';

// The Listening tab (#/listening; shared/listening.ts): today's questions,
// what catches you, the practice tests by level with how you've done, and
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
  const [problems, setProblems] = useState<string[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const read = async (file: File) => {
    setDone(null);
    const { tests, problems } = parseListeningFile(await file.text());
    setProblems(problems);
    if (!tests.length) return;
    setSending(true);
    try {
      const r = await api.saveListeningTests(tests);
      setDone([r.added && `${plural(r.added, 'test')} added`, r.updated && `${plural(r.updated, 'test')} updated`].filter(Boolean).join(', ') + '.');
      onAdded();
    } catch (e) {
      setProblems([(e as Error).message]);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="card stack stack--tight" aria-label="Add tests">
      <h2>Add tests</h2>
      <p className="muted small">A JSON file with a test's video, its questions' times and answers, and what was said. Adding a test again updates it and keeps your answers.</p>
      <label className="field">
        <span>Test file</span>
        <input
          type="file"
          accept=".json,application/json"
          disabled={sending}
          data-testid="listening-file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void read(file);
          }}
        />
      </label>
      {sending && <p className="muted small">Adding…</p>}
      {done && (
        <Notice kind="success">
          <p data-testid="listening-added">{done}</p>
        </Notice>
      )}
      {problems.length > 0 && (
        <Notice kind="error">
          <ul data-testid="listening-problems">
            {problems.slice(0, 8).map((p) => (
              <li key={p}>{p}</li>
            ))}
            {problems.length > 8 && <li>…and {problems.length - 8} more</li>}
          </ul>
        </Notice>
      )}
    </section>
  );
}
