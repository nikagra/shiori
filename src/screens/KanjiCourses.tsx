import { useEffect, useState } from 'react';
import { api, writtenForm, type LessonProposals, type ListSummary } from '../api';
import { BackLink, DangerButton, DangerZone, Notice, plural } from '../components/ui';
import { KanjiTestCard } from '../components/KanjiTestCard';
import { batchHref, courseHref, lessonHref } from '../nav';
import { batches, lessonName, MAX_COURSE_TEXT, nextInCourse, MAX_LINKS, type CourseSummary, type LessonSummary } from '../../shared/kanjiCourse';

// Kanji courses (#/kanji-courses, under Study; Mikita, 8 Dec 2026): a class's or a book's
// kanji in lessons. Lessons are made here: a lesson's kanji are attached on
// its page, and words are linked from a list at once (Link words to lessons)
// or one by one (the Kanji lessons in a word's editor; a word can be in several). The words stay in their own lists.

/** Loads the courses and the lists (to pick a course's word list). */
function useCourses() {
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [lists, setLists] = useState<ListSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const load = () => api.kanjiCourses().then(setCourses, (e: Error) => setError(e.message));
  useEffect(() => {
    load();
    api.lists().then(setLists, (e: Error) => setError(e.message));
  }, []);
  /** Runs a change, then loads the courses again. True when it worked. */
  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
      await load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };
  return { courses, lists: lists.filter((l) => !l.archived), error, run };
}

const kanjiCount = (c: CourseSummary) => c.lessons.reduce((n, l) => n + [...l.kanji].length, 0);

function ListSelect({ lists, value, onChange, label }: { lists: ListSummary[]; value: number | null; onChange: (id: number | null) => void; label: string }) {
  return (
    <select className="select--auto" aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}>
      <option value="">No list</option>
      {lists.map((l) => (
        <option key={l.id} value={l.id}>
          {l.name}
        </option>
      ))}
    </select>
  );
}

/**
 * The Kanji screen (#/kanji-courses; Mikita, 17 Dec 2026: courses were hard to
 * find): each course with its next batch to learn, then test practice, then
 * a new course.
 */
export function KanjiCourses() {
  const { courses, lists, error, run } = useCourses();
  const [name, setName] = useState('');
  const [listId, setListId] = useState<number | null>(null);

  return (
    <div className="stack">
      <BackLink href="#/study">Study</BackLink>
      <h1>Kanji</h1>
      {error && <Notice kind="error">{error}</Notice>}
      {!courses ? (
        !error && <p className="muted">Loading…</p>
      ) : (
        courses.map((c) => <CourseCard key={c.id} course={c} />)
      )}

      <KanjiTestCard />

      <details className="more" open={courses?.length === 0}>
        <summary>New course</summary>
        <form
          className="stack stack--tight"
          aria-label="New course"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => api.createKanjiCourse({ name, listId })).then((ok) => ok && setName(''));
          }}
        >
          <p className="muted small">
            A course is a class's or a book's kanji, in lessons. Its word list holds the words you learn for it; words from other lists can be linked to
            its lessons too.
          </p>
          <input aria-label="Course name" placeholder="e.g. N3 Somatome" value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_COURSE_TEXT} />
          <label className="row row--between">
            <span>Word list</span>
            <ListSelect lists={lists} value={listId} onChange={setListId} label="Word list of the new course" />
          </label>
          <button className="button" disabled={!name.trim()}>
            Add course
          </button>
        </form>
      </details>
    </div>
  );
}

/** A course on the Kanji screen: how far you are, and its next batch to learn. */
function CourseCard({ course }: { course: CourseSummary }) {
  const total = kanjiCount(course);
  const introduced = course.lessons.reduce((n, l) => n + l.introduced, 0);
  const next = nextInCourse(course);
  return (
    <section className="card stack stack--tight" aria-label={course.name} data-testid="kanji-course">
      <div className="row row--between">
        <h2>{course.name}</h2>
        <span className="muted small">
          {introduced} of {plural(total, 'kanji', 'kanji')} introduced
        </span>
      </div>
      {next ? (
        <>
          <a className="list-item" href={lessonHref(next.lesson.id)}>
            <span>
              <strong>{lessonName(next.lesson.label)}</strong> {next.lesson.title}
              <br />
              <span className="muted small">
                Batch {next.batch} of {batches([...next.lesson.kanji]).length} next ·{' '}
                <span lang="ja" className="kanji-row">
                  {next.kanji.join(' ')}
                </span>
              </span>
            </span>
            <span aria-hidden="true">›</span>
          </a>
          <a className="button button--primary button--wide" href={batchHref(next.lesson.id, next.batch)} data-testid="learn-batch">
            Learn batch {next.batch}
          </a>
        </>
      ) : (
        <p className="muted small">{total > 0 ? 'Every kanji is introduced.' : 'No kanji yet: open a lesson to attach its kanji.'}</p>
      )}
      <a className="link-button" href={courseHref(course.id)}>
        All {plural(course.lessons.length, 'lesson')}
      </a>
    </section>
  );
}

/** The lessons in their groups, in order ("Week 1": its days), or one run when none has a group. */
function grouped(lessons: LessonSummary[]): { group: string | null; lessons: LessonSummary[] }[] {
  const out: { group: string | null; lessons: LessonSummary[] }[] = [];
  for (const l of lessons) {
    const last = out[out.length - 1];
    if (last && last.group === l.group) last.lessons.push(l);
    else out.push({ group: l.group, lessons: [l] });
  }
  return out;
}

export function KanjiCourse({ id }: { id: number }) {
  const { courses, lists, error, run } = useCourses();
  const course = courses?.find((c) => c.id === id);
  const [rename, setRename] = useState('');
  const [lesson, setLesson] = useState({ label: '', title: '', group: '' });
  useEffect(() => {
    if (!course) return;
    setRename(course.name);
    const last = course.lessons[course.lessons.length - 1];
    const next = last && /^\d+$/.test(last.label) ? String(Number(last.label) + 1) : '';
    setLesson((l) => ({ label: l.label || next, title: l.title, group: l.group || (last?.group ?? '') }));
  }, [course?.name, course?.lessons.length]);

  const back = <BackLink href="#/kanji-courses">Kanji</BackLink>;
  if (!courses) return <div className="stack">{back}{error ? <Notice kind="error">{error}</Notice> : <p className="muted">Loading…</p>}</div>;
  if (!course) return <div className="stack">{back}<Notice kind="error">This course isn't there any more.</Notice></div>;

  return (
    <div className="stack">
      {back}
      <h1>{course.name}</h1>
      <p className="muted small">
        {plural(course.lessons.length, 'lesson')} · {plural(kanjiCount(course), 'kanji', 'kanji')}
      </p>
      {error && <Notice kind="error">{error}</Notice>}

      <section className="stack stack--tight" aria-label="Lessons">
        <h2>Lessons</h2>
        {course.lessons.length === 0 && <p className="muted small">No lessons yet. Add the first one below.</p>}
        {grouped(course.lessons).map((g, i) => (
          <div key={`${g.group}-${i}`} className="stack stack--tight">
            {g.group && <h3 className="small muted">{g.group}</h3>}
            <ul className="plain-list stack stack--tight">
              {g.lessons.map((l) => (
                <li key={l.id}>
                  <a className="list-item" href={lessonHref(l.id)} data-testid="course-lesson">
                    <span>
                      <strong>{lessonName(l.label)}</strong> {l.title}
                      <br />
                      <span lang="ja" className="kanji-row">
                        {l.kanji || '—'}
                      </span>
                      <span className="muted small">
                        {' '}
                        · {plural(l.words, 'word')}
                        {l.kanji && ` · ${l.introduced === [...l.kanji].length ? 'all' : l.introduced} introduced`}
                      </span>
                    </span>
                    <span aria-hidden="true">›</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <form
        className="card stack stack--tight"
        aria-label="New lesson"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => api.createKanjiLesson(id, lesson)).then((ok) => ok && setLesson({ label: '', title: '', group: lesson.group }));
        }}
      >
        <h2>New lesson</h2>
        <div className="word-editor__fields">
          <label className="field">
            <span>Number</span>
            <input value={lesson.label} onChange={(e) => setLesson({ ...lesson, label: e.target.value })} placeholder="21 or 1-1" maxLength={MAX_COURSE_TEXT} />
          </label>
          <label className="field">
            <span>Group (optional)</span>
            <input value={lesson.group} onChange={(e) => setLesson({ ...lesson, group: e.target.value })} placeholder="Week 1" maxLength={MAX_COURSE_TEXT} />
          </label>
        </div>
        <label className="field">
          <span>Title (optional)</span>
          <input value={lesson.title} onChange={(e) => setLesson({ ...lesson, title: e.target.value })} placeholder="交通 Traffic" maxLength={MAX_COURSE_TEXT} />
        </label>
        <button className="button" disabled={!lesson.label.trim()}>
          Add lesson
        </button>
        <p className="muted small">Then open it to attach its kanji.</p>
      </form>

      <section className="card stack stack--tight" aria-label="Words">
        <h2>Words</h2>
        <label className="row row--between">
          <span>Word list</span>
          <ListSelect lists={lists} value={course.listId} onChange={(listId) => run(() => api.updateKanjiCourse(id, { listId }))} label="Word list of the course" />
        </label>
        <p className="muted small">
          Test practice asks the words of this list, and the words linked to the lessons from any list. Linking a list's words puts each in the
          lesson its kanji point to, for you to check first.
        </p>
        <a className="button" href={courseHref(id, { list: course.listId })}>
          Link words to lessons
        </a>
      </section>

      <details className="more">
        <summary>Rename</summary>
        <div className="stack">
          <form
            className="add-row"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => api.updateKanjiCourse(id, { name: rename }));
            }}
          >
            <input aria-label={`Rename ${course.name}`} value={rename} onChange={(e) => setRename(e.target.value)} maxLength={MAX_COURSE_TEXT} />
            <button className="button" disabled={!rename.trim() || rename.trim() === course.name}>
              Rename
            </button>
          </form>
        </div>
      </details>

      <DangerZone>
        <DangerButton
          confirm={`Delete ${course.name} and its lessons? Its words stay in their lists.`}
          onConfirm={() => run(() => api.deleteKanjiCourse(id)).then((ok) => ok && (location.hash = '#/kanji-courses'))}
        >
          Delete course
        </DangerButton>
      </DangerZone>
    </div>
  );
}

/**
 * "Link words to lessons" (Mikita, 8 Dec: "batch automation on list level"):
 * a list's words not in one of the course's lessons yet, each with the lesson
 * its kanji point to, checked; you uncheck any that's wrong and link the rest.
 */
export function LinkWords({ courseId, listId: firstList }: { courseId: number; listId: number | null }) {
  const { courses, lists, error: loadError } = useCourses();
  const course = courses?.find((c) => c.id === courseId);
  const [listId, setListId] = useState<number | null>(firstList);
  const [data, setData] = useState<LessonProposals | null>(null);
  const [off, setOff] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // The links the last "Link" made, so a slip can be undone at once.
  const [lastLinks, setLastLinks] = useState<{ lessonId: number; wordId: number }[]>([]);
  const [busy, setBusy] = useState(false);

  /**
   * Loads the proposals. After a link the rest start unchecked (Mikita, 9 Dec):
   * a second tap on the button must not link the whole list.
   */
  const load = (list: number, uncheck = false) =>
    api.lessonProposals(courseId, list).then(
      (d) => {
        setData(d);
        setOff(uncheck ? new Set(d.proposals.map((p) => p.word.id)) : new Set());
      },
      (e: Error) => setError(e.message),
    );
  useEffect(() => {
    setData(null);
    setDone(null);
    setLastLinks([]);
    if (listId !== null) load(listId);
  }, [listId]);

  const picked = data ? data.proposals.filter((p) => !off.has(p.word.id)) : [];
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      // In parts the server takes at once, for a long list.
      const links = picked.map((p) => ({ lessonId: p.lesson.id, wordId: p.word.id }));
      let linked = 0;
      for (let i = 0; i < links.length; i += MAX_LINKS) linked += (await api.linkLessonWords(links.slice(i, i + MAX_LINKS))).linked;
      setDone(`Linked ${plural(linked, 'word')}.`);
      setLastLinks(links);
      if (listId !== null) await load(listId, true);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };
  const undo = async () => {
    setBusy(true);
    setError(null);
    try {
      let unlinked = 0;
      for (let i = 0; i < lastLinks.length; i += MAX_LINKS) unlinked += (await api.unlinkLessonWords(lastLinks.slice(i, i + MAX_LINKS))).unlinked;
      setDone(`Took ${plural(unlinked, 'word')} out of their lessons again.`);
      setLastLinks([]);
      if (listId !== null) await load(listId);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <div className="stack">
      <BackLink href={courseHref(courseId)}>{course?.name ?? 'Course'}</BackLink>
      <h1>Link words to lessons</h1>
      <p className="muted">
        Each word not in a lesson yet is proposed for the latest lesson that teaches one of its kanji. Uncheck any that's wrong; in a word's
        editor you can put it in other lessons too.
      </p>
      {(error || loadError) && <Notice kind="error">{error ?? loadError}</Notice>}
      <label className="row row--between">
        <span>Words from</span>
        <ListSelect lists={lists} value={listId} onChange={setListId} label="Words from list" />
      </label>
      {done && (
        <Notice kind="success">
          <span data-testid="link-done">{done}</span>
          {lastLinks.length > 0 && (
            <>
              {' '}
              <button type="button" className="link-button" disabled={busy} onClick={undo}>
                Undo
              </button>
            </>
          )}
        </Notice>
      )}
      {listId !== null && !data && !error && <p className="muted">Loading…</p>}
      {data && (
        <>
          {data.proposals.length === 0 ? (
            <p className="muted" data-testid="link-none">
              Every word of this list with the course's kanji is in a lesson already.
            </p>
          ) : (
            <>
              <div className="row row--between">
                <strong>{plural(data.proposals.length, 'word')} to link</strong>
                <button type="button" className="link-button" onClick={() => setOff(off.size ? new Set() : new Set(data.proposals.map((p) => p.word.id)))}>
                  {off.size ? 'Check all' : 'Uncheck all'}
                </button>
              </div>
              <ul className="word-list" data-testid="link-proposals">
                {data.proposals.map((p) => (
                  <li key={p.word.id} className="word-row">
                    <label className="word-row__head word-row__head--pick">
                      <input
                        type="checkbox"
                        checked={!off.has(p.word.id)}
                        onChange={() => {
                          const next = new Set(off);
                          if (!next.delete(p.word.id)) next.add(p.word.id);
                          setOff(next);
                        }}
                      />
                      <span className="word-row__jp" lang="ja">
                        <span className="word-row__written">{writtenForm(p.word)}</span>
                        <span className="word-row__kana">{p.word.kana}</span>
                      </span>
                      <span className="word-row__text">
                        <span className="word-row__meaning">{p.word.coreMeaning}</span>
                      </span>
                      <span className="badge">{lessonName(p.lesson.label)}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <button className="button button--primary" disabled={busy || picked.length === 0} onClick={save}>
                {busy ? 'Linking…' : `Link ${plural(picked.length, 'word')}`}
              </button>
            </>
          )}
          {data.skipped.length > 0 && (
            <details className="small">
              <summary className="muted">{plural(data.skipped.length, 'word')} with none of the course's kanji, left out</summary>
              <p lang="ja">{data.skipped.map((w) => writtenForm(w)).join('、')}</p>
            </details>
          )}
        </>
      )}
    </div>
  );
}
