import { useState } from 'react';
import { api } from '../api';
import { Notice, plural } from './ui';
import { lessonsLabel } from '../../shared/kanjiCourse';
import { addReadiness, MAX_TEST_NAME, readinessText, testIn, testScope, type KanjiTestLesson, type KanjiTestPlan, type LessonReadiness } from '../../shared/kanjiTest';

// The tests of a kanji course on test practice (phase 3b; Mikita, 8 Dec
// 2026): a small lesson test now and then, a summary test now and again.
// Each is a name, a date and the lessons it covers; Prepare picks its lessons
// below, and a new or edited test covers the lessons picked below.

interface Props {
  courseId: number;
  lessons: readonly KanjiTestLesson[];
  tests: readonly KanjiTestPlan[];
  /** The lessons picked below. */
  picked: ReadonlySet<number>;
  /** The test being prepared for (its lessons are the ones picked), or null. */
  preparing: number | null;
  readiness: ReadonlyMap<number, LessonReadiness>;
  onPrepare: (test: KanjiTestPlan) => void;
  onChange: (tests: KanjiTestPlan[]) => void;
}

interface Draft {
  /** null: a new test. */
  id: number | null;
  name: string;
  date: string;
}

export function KanjiTestPlans({ courseId, lessons, tests, picked, preparing, readiness, onPrepare, onChange }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = new Date();
  const pickedIds = lessons.filter((l) => picked.has(l.lesson)).map((l) => l.lesson);

  const run = async (work: () => Promise<KanjiTestPlan[]>) => {
    setSending(true);
    setError(null);
    try {
      onChange(await work());
      setDraft(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };
  // A test saved covers the lessons picked: it's the one being prepared for.
  const save = (d: Draft) => {
    let saved: KanjiTestPlan | null = null;
    return run(async () => {
      const fields = { name: d.name.trim(), date: d.date || null, lessons: pickedIds };
      const test = d.id === null ? await api.createKanjiTest({ courseId, ...fields }) : await api.updateKanjiTest(d.id, fields);
      saved = test;
      return sortTests([...tests.filter((t) => t.id !== test.id), test]);
    }).then(() => saved && onPrepare(saved));
  };
  const remove = (test: KanjiTestPlan) => {
    if (!window.confirm(`Delete ${test.name}? Your answers and reviews stay.`)) return;
    run(async () => {
      await api.deleteKanjiTest(test.id);
      return tests.filter((t) => t.id !== test.id);
    });
  };

  return (
    <section className="card stack stack--tight" aria-label="Tests">
      <div className="row row--between">
        <h2>Tests</h2>
        {!draft && (
          <button type="button" className="link-button" onClick={() => setDraft({ id: null, name: '', date: '' })}>
            New test
          </button>
        )}
      </div>
      {tests.length === 0 && !draft && <p className="small muted">No tests yet. A new test covers the lessons you pick below.</p>}
      <ul className="kanji-tests">
        {tests.map((t) => {
          if (draft?.id === t.id) return <li key={t.id}>{form()}</li>;
          const countdown = testIn(t.date, now);
          const ready = addReadiness(t.lessons.flatMap((id) => readiness.get(id) ?? []));
          return (
            <li key={t.id} className={`kanji-test${preparing === t.id ? ' is-active' : ''}`} data-testid="kanji-test">
              <div className="row row--between">
                <strong>{t.name}</strong>
                {countdown ? <span className="badge">{countdown}</span> : <span className="small muted">{t.date ? 'Done' : 'No date'}</span>}
              </div>
              <p className="small muted">
                {testScope(t.lessons.length)}: {lessonsLabel(t.lessons, lessons.map((l) => ({ lesson: l.lesson, label: l.label })))}
              </p>
              <p className="small" data-testid="kanji-test-readiness">{readinessText(ready)}</p>
              <div className="row">
                <button type="button" className={`button${preparing === t.id ? '' : ' button--primary'}`} disabled={preparing === t.id} onClick={() => onPrepare(t)}>
                  {preparing === t.id ? 'Preparing' : 'Prepare'}
                </button>
                <button type="button" className="link-button" disabled={!!draft} onClick={() => {
                    onPrepare(t);
                    setDraft({ id: t.id, name: t.name, date: t.date ?? '' });
                  }}>
                  Edit
                </button>
              </div>
            </li>
          );
        })}
        {draft?.id === null && <li>{form()}</li>}
      </ul>
      {error && <Notice kind="error">{error}</Notice>}
    </section>
  );

  function form() {
    if (!draft) return null;
    const editing = draft.id === null ? null : tests.find((t) => t.id === draft.id) ?? null;
    return (
      <form
        className="stack stack--tight kanji-test-form"
        aria-label={editing ? `Edit ${editing.name}` : 'New test'}
        onSubmit={(e) => {
          e.preventDefault();
          save(draft);
        }}
      >
        <label className="stack stack--tight">
          <span>Name</span>
          <input value={draft.name} maxLength={MAX_TEST_NAME} placeholder="L5–L6 test" onChange={(e) => setDraft({ ...draft, name: e.target.value })} required />
        </label>
        <label className="row row--between">
          <span>Date</span>
          <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
        </label>
        <p className="small muted" data-testid="kanji-test-form-lessons">
          {pickedIds.length
            ? `${testScope(pickedIds.length)}: the ${plural(pickedIds.length, 'lesson')} picked below (${lessonsLabel(pickedIds, lessons.map((l) => ({ lesson: l.lesson, label: l.label })))}).`
            : 'Pick the lessons it covers below.'}
        </p>
        <div className="row">
          <button type="submit" className="button button--primary" disabled={sending || !draft.name.trim() || !pickedIds.length}>
            {editing ? 'Save' : 'Add test'}
          </button>
          <button type="button" className="button" onClick={() => setDraft(null)}>
            Cancel
          </button>
          {editing && (
            <button type="button" className="button button--again" disabled={sending} onClick={() => remove(editing)}>
              Delete
            </button>
          )}
        </div>
      </form>
    );
  }
}

/** As the server lists them: dated ones first, by date. */
export const sortTests = (tests: KanjiTestPlan[]) =>
  [...tests].sort((a, b) => (a.date === null ? 1 : 0) - (b.date === null ? 1 : 0) || (a.date ?? '').localeCompare(b.date ?? '') || a.id - b.id);
