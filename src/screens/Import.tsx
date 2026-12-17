import { useEffect, useState } from 'react';
import { api, type ImportResult, type LessonDetail, type ListSummary } from '../api';
import { lessonHref } from '../nav';
import { lessonHeading, lessonName, lessonTitle } from '../../shared/kanjiCourse';
import { Notice } from '../components/ui';
import { lookUpAll } from '../components/DictSearch';
import { firstOpenList } from '../../shared/lists';

/** Words going into a kanji lesson: what happens to them (an import into it, or Add many words). */
export function IntoLessonNotice({ lesson, lists, testId }: { lesson: LessonDetail; lists: ListSummary[] | null; testId: string }) {
  return (
    <Notice>
      <p data-testid={testId}>
        Into {lessonTitle(lesson)}: the words are linked to this lesson, the ones you already have too. Words written with none of the lesson's kanji are
        left out of it.
        {lists && !lists.some((l) => l.id === lesson.listId) && ` ${lesson.courseName} has no open word list, so pick the list they go to below.`}
      </p>
    </Notice>
  );
}

/** `lessonId`: import a Renshuu list made for one kanji lesson, and link its words to the lesson (Mikita, 8 Dec). */
export function Import({ lessonId = null }: { lessonId?: number | null }) {
  const [lesson, setLesson] = useState<LessonDetail | null>(null);
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [lists, setLists] = useState<ListSummary[] | null>(null);
  const [listId, setListId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Words still to look up in the dictionary after an import, then how many were found. */
  const [lookUp, setLookUp] = useState<{ remaining: number; found: number | null; notLoaded?: boolean } | null>(null);

  useEffect(() => {
    // Into a lesson, the words go to its course's list unless you pick another.
    const into = lessonId === null ? Promise.resolve(null) : api.kanjiLesson(lessonId);
    Promise.all([api.lists(), into]).then(
      ([all, l]) => {
        const open = all.filter((x) => !x.archived);
        setLists(open);
        setLesson(l);
        // Keep a list already picked: a late answer (StrictMode loads twice) mustn't reset it.
        setListId((picked) => picked ?? firstOpenList(open, l?.listId));
      },
      (e: Error) => setError(e.message),
    );
  }, [lessonId]);

  async function submit() {
    if (listId === null) return;
    setBusy(true);
    setError(null);
    setResult(null);
    setLookUp(null);
    try {
      const imported = await api.importText(text, listId, lesson?.id);
      setResult(imported);
      if (imported.added > 0) {
        // Each new word gets its dictionary entry: readings per kanji, and a
        // flag in the check pass when none fits.
        setLookUp({ remaining: imported.added, found: null });
        try {
          const { looked, matched } = await lookUpAll((remaining) => setLookUp({ remaining, found: null }));
          setLookUp({ remaining: 0, found: matched, notLoaded: looked === 0 });
        } catch (e) {
          // The words are in; Settings › Dictionary can look them up later.
          setLookUp(null);
          throw e;
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      {lesson ? (
        <a href={lessonHref(lesson.id)} className="link-button link-button--back">
          ‹ {lessonHeading(lesson)}
        </a>
      ) : (
        <a href="#/settings" className="link-button link-button--back">
          ‹ Settings
        </a>
      )}
      <h1>Import from Renshuu</h1>
      {lesson && <IntoLessonNotice lesson={lesson} lists={lists} testId="import-lesson" />}
      <p className="muted">
        In Renshuu, export a list as <strong>Custom</strong> with all fields (word, reading, definition, type, mastery), one word per line. Basic exports work
        too. Words you already have are skipped.
      </p>

      <label className="field">
        <span>Export file</span>
        <input
          type="file"
          accept=".txt,.csv,.tsv,text/plain"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setFileName(file.name);
            setText(await file.text());
          }}
        />
      </label>

      <label className="field">
        <span>…or paste it</span>
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="残酷/ざんこく - cruel, brutal" lang="ja" />
      </label>

      <label className="field">
        <span>Which list is it?</span>
        <select value={listId ?? ''} onChange={(e) => setListId(Number(e.target.value))} disabled={!lists}>
          {lists?.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <p className="muted small">
        Need another list? Add it in <a href="#/lists">Lists</a>.
      </p>

      <button className="button button--primary" disabled={busy || !text.trim() || listId === null} onClick={submit}>
        {busy ? 'Importing…' : fileName ? `Import ${fileName}` : 'Import'}
      </button>

      {error && <Notice kind="error">{error}</Notice>}
      {result && (
        <Notice kind="success">
          <p data-testid="import-result">
            Added <strong>{result.added}</strong> words
            {result.joined > 0 && <>, put {result.joined} you had in other lists in this one too</>}
            {result.duplicates > 0 && <>, skipped {result.duplicates} already in it</>} ({result.format} format).
          </p>
          {result.issues.length > 0 && (
            <details>
              <summary>{result.issues.length} lines could not be read</summary>
              <ul>
                {result.issues.map((i) => (
                  <li key={i.line}>
                    Line {i.line}: {i.reason} — <code>{i.text}</code>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {result.lesson && lesson && (
            <p data-testid="import-lesson-result">
              Linked <strong>{result.lesson.linked}</strong> to {lessonName(lesson.label)}
              {result.lesson.skipped.length > 0 && (
                <>
                  ; left out <span lang="ja">{result.lesson.skipped.join('、')}</span> (none of the lesson's kanji)
                </>
              )}
              . <a href={lessonHref(lesson.id)}>Back to the lesson</a>
            </p>
          )}
          {lookUp && (
            <p data-testid="import-lookup">
              {lookUp.found === null
                ? `Looking the words up in the dictionary… ${lookUp.remaining} to go.`
                : lookUp.notLoaded
                  ? 'The dictionary isn’t loaded yet, so they’ll be looked up later.'
                  : `Found ${lookUp.found} of them in the dictionary.`}
            </p>
          )}
          {result.added > 0 && (
            <p>
              Next: <a href="#/check">check which ones you already know</a>.
            </p>
          )}
        </Notice>
      )}
    </div>
  );
}
