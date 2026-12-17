import { useEffect, useState } from 'react';
import { api, writtenForm, type LessonDetail } from '../api';
import { rememberKanji, kanjiMeanings, useKanji } from '../components/KanjiStrip';
import { Notice, plural } from '../components/ui';
import { addManyHref, batchHref, courseHref, hashFor, kanjiHref, wordHref } from '../nav';
import { batches, kanjiToAttach, lessonHeading, lessonName, MAX_COURSE_TEXT, MAX_LESSON_KANJI } from '../../shared/kanjiCourse';
import { kanjiQuery } from '../../shared/dictionary';
import { STATE_LABELS } from '../../shared/wordSearch';

// A kanji lesson (#/kanji-lessons/5): its kanji in order, as they're
// introduced in batches of three, and the words linked to it. Kanji are
// attached from the dictionary: typed or pasted as they are, or found by a
// reading (Mikita, 8 Dec).

/** The lesson's import link: Settings › Import, with the words linked to this lesson. */
export const lessonImportHref = (id: number) => hashFor('settings/import', { lesson: id });

export function KanjiLesson({ id }: { id: number }) {
  const [lesson, setLesson] = useState<LessonDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Moving, taking out and adding kanji show only while editing, so learning the batches comes first.
  const [editing, setEditing] = useState(false);
  const load = () => api.kanjiLesson(id).then(setLesson, (e: Error) => setError(e.message));
  useEffect(() => {
    load();
  }, [id]);

  /** Runs a change, then loads the lesson again. True when it worked. */
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    let ok = true;
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
      ok = false;
    }
    await load();
    setBusy(false);
    return ok;
  };
  const setKanji = (kanji: string[]) => run(() => api.updateKanjiLesson(id, { kanji: kanji.join(''), was: lesson?.kanji ?? '' }));

  if (!lesson) return error ? <Notice kind="error">{error}</Notice> : <p className="muted">Loading…</p>;
  const kanji = [...lesson.kanji];

  return (
    <div className="stack">
      <a href={courseHref(lesson.courseId)} className="link-button link-button--back">
        ‹ {lesson.courseName}
      </a>
      <h1>{lessonHeading(lesson)}</h1>
      {lesson.group && <p className="muted small">{lesson.group}</p>}
      {error && <Notice kind="error">{error}</Notice>}

      <section className="stack stack--tight" aria-label="Kanji">
        <div className="row row--between">
          <h2>{plural(kanji.length, 'kanji', 'kanji')}</h2>
          <button type="button" className="link-button" aria-pressed={editing || kanji.length === 0} onClick={() => setEditing(!editing)} hidden={kanji.length === 0}>
            {editing ? 'Done' : 'Edit kanji'}
          </button>
        </div>
        {kanji.length === 0 ? (
          <p className="muted small">No kanji yet. Add them below.</p>
        ) : (
          <>
            <p className="muted small">Introduced in this order, in batches of three (the last takes two to four).</p>
            {batches(kanji).map((batch, b) => (
              <LessonBatch
                key={b}
                href={batchHref(id, b + 1)}
                introduced={batch.every((k) => lesson.introducedKanji.includes(k))}
                editing={editing}
                number={b + 1}
                batch={batch}
                busy={busy}
                first={kanji.indexOf(batch[0])}
                move={(at, by) => {
                  const next = [...kanji];
                  [next[at], next[at + by]] = [next[at + by], next[at]];
                  setKanji(next);
                }}
                remove={(k) => setKanji(kanji.filter((x) => x !== k))}
                last={kanji.length - 1}
              />
            ))}
          </>
        )}
        {kanji.length > 0 && (
          <div className="row row--between">
            <span className="small muted" data-testid="lesson-introduced">
              {lesson.introduced} of {plural(kanji.length, 'kanji', 'kanji')} introduced
            </span>
            {lesson.introduced < kanji.length ? (
              <button type="button" className="button button--small" disabled={busy} onClick={() => run(() => api.setKanjiIntroduced(kanji, true))}>
                I know these
              </button>
            ) : (
              <button type="button" className="button button--small" disabled={busy} onClick={() => {
                  // A kanji is introduced once, for every course it's in.
                  if (window.confirm(`Mark ${kanji.join(' ')} as not introduced, in every course? Their batches ask you to learn them again.`))
                    run(() => api.setKanjiIntroduced(kanji, false));
                }}
              >
                Introduce them again
              </button>
            )}
          </div>
        )}
        {(editing || kanji.length === 0) && <AddKanji have={kanji} busy={busy} add={(more) => setKanji([...kanji, ...more])} />}
      </section>

      <section className="stack stack--tight" aria-label="Words">
        <h2>{plural(lesson.wordList.length, 'word')}</h2>
        {lesson.wordList.length === 0 ? (
          <p className="muted small">No words linked yet.</p>
        ) : (
          <ul className="word-list" data-testid="lesson-words">
            {lesson.wordList.map((w) => (
              <li key={w.id} className="word-row">
                <div className="word-row__head">
                  <a className="word-row__jp" lang="ja" href={w.listId !== null ? wordHref(w.listId, w.id) : undefined}>
                    <span className="word-row__written">{writtenForm(w)}</span>
                    <span className="word-row__kana">{w.kana}</span>
                  </a>
                  <span className="word-row__text">
                    <span className="word-row__meaning">{w.coreMeaning}</span>
                    <span className="muted small">
                      {w.listName ? `${w.listName} · ` : ''}
                      {STATE_LABELS[w.status].toLowerCase()}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="button button--small"
                    disabled={busy}
                    aria-label={`Take ${writtenForm(w)} out of the lesson`}
                    onClick={() => run(() => api.unlinkLessonWord(id, w.id))}
                  >
                    Take out
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small">Taking a word out of the lesson keeps it in its list.</p>
        <div className="row">
          <a className="button" href={addManyHref({ lesson: id })}>
            Add many words
          </a>
          <a className="button" href={lessonImportHref(id)}>
            Import a Renshuu list into it
          </a>
          <a className="button" href={courseHref(lesson.courseId, { list: lesson.listId })}>
            Link words from a list
          </a>
        </div>
        <p className="muted small">One word at a time: open it in its list and tick its kanji lessons. A word can be in several lessons.</p>
      </section>

      <details className="more">
        <summary>Number, title, group, delete</summary>
        <LessonFields lesson={lesson} busy={busy} save={(changes) => run(() => api.updateKanjiLesson(id, changes))} />
        <div className="row">
          <button
            type="button"
            className="button button--again"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Delete ${lessonName(lesson.label)}? Its words stay in their lists.`)) {
                run(() => api.deleteKanjiLesson(id)).then((ok) => ok && (location.hash = courseHref(lesson.courseId)));
              }
            }}
          >
            Delete lesson
          </button>
        </div>
      </details>
    </div>
  );
}

/** One batch of a lesson's kanji: each with its meanings, moved up or down, or taken out. */
function LessonBatch({
  number,
  href,
  introduced,
  editing,
  batch,
  first,
  last,
  busy,
  move,
  remove,
}: {
  number: number;
  /** The batch's introduction and check. */
  href: string;
  introduced: boolean;
  editing: boolean;
  batch: string[];
  first: number;
  last: number;
  busy: boolean;
  move: (at: number, by: -1 | 1) => void;
  remove: (k: string) => void;
}) {
  const entries = useKanji(batch.join(''));
  return (
    <div className="kanji-lesson" data-testid="lesson-batch">
      <div className="row row--between">
        <span className="kanji-lesson__name">
          Batch {number}
          {introduced && <span className="badge badge--state-graduated">Introduced</span>}
        </span>
        <a className={`button button--small${introduced ? '' : ' button--primary'}`} href={href}>
          {introduced ? 'Go through again' : 'Learn'}
        </a>
      </div>
      <ul className="plain-list">
        {entries.map(({ literal, entry }, i) => {
          const at = first + i;
          return (
            <li key={literal} className="row row--between lesson-kanji">
              <a href={kanjiHref(literal)} className="lesson-kanji__char" lang="ja">
                {literal}
              </a>
              <span className="lesson-kanji__meaning small">{entry ? kanjiMeanings(entry) : ''}</span>
              <span className="row" hidden={!editing}>
                <button type="button" className="icon-button" aria-label={`Move ${literal} earlier`} disabled={busy || at === 0} onClick={() => move(at, -1)}>
                  ↑
                </button>
                <button type="button" className="icon-button" aria-label={`Move ${literal} later`} disabled={busy || at === last} onClick={() => move(at, 1)}>
                  ↓
                </button>
                <button type="button" className="icon-button" aria-label={`Take ${literal} out`} disabled={busy} onClick={() => remove(literal)}>
                  ×
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Adds kanji from the dictionary: kanji typed or pasted are added as they
 * are (each once, in order); a reading (こう, kou) shows the kanji read so,
 * to tap.
 */
function AddKanji({ have, busy, add }: { have: string[]; busy: boolean; add: (kanji: string[]) => void }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ reading: string; kanji: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const room = MAX_LESSON_KANJI - have.length;

  const submit = () => {
    setError(null);
    const all = kanjiToAttach(text);
    const typed = all.filter((k) => !have.includes(k));
    if (all.length && !typed.length) return setError(`Already in the lesson: ${all.join('')}.`);
    if (typed.length) {
      if (typed.length > room) setError(`A lesson holds at most ${MAX_LESSON_KANJI} kanji: ${typed.slice(room).join('')} didn't fit.`);
      add(typed.slice(0, room));
      setText('');
      setFound(null);
      return;
    }
    const { reading } = kanjiQuery(`${text} #kanji`);
    if (!reading) return setError('Type kanji, or a reading to find them by (こう or kou).');
    api.kanjiByReading(reading).then(
      (r) => {
        rememberKanji(r.kanji);
        setFound({ reading, kanji: r.kanji.map((k) => k.literal) });
      },
      (e: Error) => setError(e.message),
    );
  };

  return (
    <div className="card stack stack--tight" aria-label="Add kanji" role="group">
      <form
        className="add-row"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input lang="ja" aria-label="Kanji or a reading" placeholder="構造 or こう" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
        <button className="button" disabled={busy || !text.trim() || room <= 0}>
          Add
        </button>
      </form>
      {room <= 0 && <p className="muted small">A lesson holds at most {MAX_LESSON_KANJI} kanji.</p>}
      {error && <Notice kind="error">{error}</Notice>}
      {found && <FoundKanji found={found} have={have} busy={busy} add={(k) => add([k])} />}
    </div>
  );
}

function FoundKanji({ found, have, busy, add }: { found: { reading: string; kanji: string[] }; have: string[]; busy: boolean; add: (k: string) => void }) {
  const entries = useKanji(found.kanji.join(''));
  if (!entries.length) return <p className="muted small">No kanji is read <span lang="ja">{found.reading}</span>.</p>;
  return (
    <ul className="plain-list" aria-label={`Kanji read ${found.reading}`}>
      {entries.map(({ literal, entry }) => (
        <li key={literal} className="row row--between lesson-kanji">
          <span className="lesson-kanji__char" lang="ja">
            {literal}
          </span>
          <span className="lesson-kanji__meaning small">{entry ? kanjiMeanings(entry) : ''}</span>
          <button type="button" className="button button--small" disabled={busy || have.includes(literal)} aria-label={`Add ${literal}`} onClick={() => add(literal)}>
            {have.includes(literal) ? 'Added' : 'Add'}
          </button>
        </li>
      ))}
    </ul>
  );
}

function LessonFields({ lesson, busy, save }: { lesson: LessonDetail; busy: boolean; save: (changes: { label: string; title: string; group: string }) => void }) {
  const [fields, setFields] = useState({ label: lesson.label, title: lesson.title, group: lesson.group ?? '' });
  const changed = fields.label !== lesson.label || fields.title !== lesson.title || fields.group !== (lesson.group ?? '');
  return (
    <form
      className="stack stack--tight"
      onSubmit={(e) => {
        e.preventDefault();
        save(fields);
      }}
    >
      <div className="word-editor__fields">
        <label className="field">
          <span>Number</span>
          <input value={fields.label} onChange={(e) => setFields({ ...fields, label: e.target.value })} maxLength={MAX_COURSE_TEXT} required />
        </label>
        <label className="field">
          <span>Group</span>
          <input value={fields.group} onChange={(e) => setFields({ ...fields, group: e.target.value })} maxLength={MAX_COURSE_TEXT} />
        </label>
      </div>
      <label className="field">
        <span>Title</span>
        <input value={fields.title} onChange={(e) => setFields({ ...fields, title: e.target.value })} maxLength={MAX_COURSE_TEXT} />
      </label>
      <button className="button" disabled={busy || !changed || !fields.label.trim()}>
        Save
      </button>
    </form>
  );
}
