import { useEffect, useState } from 'react';
import { api, writtenForm, type LessonDetail, type ListSummary, type ListWord } from '../api';
import { DictResults, SenseList, type SearchResults } from '../components/DictSearch';
import { Notice, plural, Progress } from '../components/ui';
import { useSettings } from '../settings';
import { dictHref, lessonHref } from '../nav';
import { BackToList } from './Dictionary';
import { mapLimit, MAX_LINES, sameWord, wordLines, wordToAdd } from '../../shared/bulkAdd';
import { lessonHeading, lessonName, lessonsUsing, lessonTitle } from '../../shared/kanjiCourse';

// Adding many words at once (Mikita, 17 Dec, after Renshuu's list tool):
// paste one word per line, every line is looked up in the dictionary, each
// shows its best entry (another can be picked), and one button adds them
// all. A word you have in another list joins this one with its progress; a
// word already in it is left as it is. Route: #/dict/many?list=…&lesson=…

/** Dictionary searches running at once while looking the lines up. */
const PARALLEL = 4;

interface Row {
  line: string;
  /** null while it's being looked up. */
  results: SearchResults | null;
  error: string | null;
  /** The entry to add (the best one unless you picked another), null when nothing was found. */
  seq: number | null;
  ticked: boolean;
  /** The entry's whole meaning is shown. */
  open: boolean;
  /** Another entry opened under "Pick another", to read before using it. */
  peek: number | null;
}

interface Outcome {
  added: number;
  joined: number;
  had: number;
  failed: string[];
  lesson: { linked: number; skipped: string[] } | null;
}

export function AddMany({ list, lessonId }: { list: number | null; lessonId: number | null }) {
  const [settings, update] = useSettings();
  const [lists, setLists] = useState<ListSummary[] | null>(null);
  const [lesson, setLesson] = useState<LessonDetail | null>(null);
  const [listId, setListId] = useState<number | null>(null);
  /** The chosen list's words, to say which you have in it already. */
  const [inList, setInList] = useState<ListWord[] | null>(null);
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [more, setMore] = useState(0);
  const [adding, setAdding] = useState<{ done: number; total: number } | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const into = lessonId === null ? Promise.resolve(null) : api.kanjiLesson(lessonId);
    Promise.all([api.lists(), into]).then(
      ([all, l]) => {
        const open = all.filter((x) => !x.archived);
        setLists(open);
        setLesson(l);
        // The list you came from, else the lesson's course list, else the last one you added to.
        const first = [list, l?.listId ?? null, settings.addList].find((id) => id !== null && open.some((x) => x.id === id));
        setListId((picked) => picked ?? first ?? open[0]?.id ?? null);
      },
      (e: Error) => setError(e.message),
    );
  }, [list, lessonId]);

  useEffect(() => {
    if (listId === null) return;
    let live = true;
    setInList(null);
    api.listWords(listId).then(
      (words) => live && setInList(words),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [listId]);

  const chosenList = lists?.find((l) => l.id === listId) ?? null;
  const setRow = (i: number, change: Partial<Row>) => setRows((all) => all && all.map((r, j) => (j === i ? { ...r, ...change } : r)));

  async function lookUp() {
    const { words, more } = wordLines(text);
    setOutcome(null);
    setError(null);
    setMore(more);
    setRows(words.map((line) => ({ line, results: null, error: null, seq: null, ticked: false, open: false, peek: null })));
    await mapLimit(words, PARALLEL, async (line, i) => {
      try {
        const found = await api.dictSearch(line);
        const seq = found.entries[0]?.seq ?? null;
        setRow(i, { results: { ...found, query: line }, seq, ticked: seq !== null });
      } catch (e) {
        setRow(i, { error: (e as Error).message });
      }
    });
  }

  /** A row's entry, the word it adds, and whether the chosen list has it already. */
  const planFor = (r: Row) => {
    const entry = r.results?.entries.find((e) => e.seq === r.seq);
    if (!entry) return null;
    const word = wordToAdd(entry, r.line);
    const had = inList?.find((w) => sameWord(w, word)) ?? null;
    const mine = r.results?.mine.find((m) => m.dictSeq === entry.seq) ?? null;
    return { entry, word, had, mine };
  };
  // A word already in the list is only linked to the lesson, so without a lesson there's nothing to do for it.
  const toAdd = (rows ?? []).filter((r) => {
    const plan = planFor(r);
    return r.ticked && plan && (!plan.had || lesson);
  });
  const lookingUp = rows?.some((r) => r.results === null && r.error === null) ?? false;

  async function addAll() {
    if (!chosenList || !inList) return;
    const out: Outcome = { added: 0, joined: 0, had: 0, failed: [], lesson: null };
    const words: { id: number; written: string | null; shown: string }[] = [];
    /** Lines done, unticked afterwards so a second tap doesn't go over them again. */
    const done = new Set<string>();
    setError(null);
    setAdding({ done: 0, total: toAdd.length });
    // One at a time: each new word takes the next place in the list.
    for (const [i, r] of toAdd.entries()) {
      const plan = planFor(r)!;
      if (plan.had) {
        out.had++;
        words.push({ id: plan.had.id, written: plan.had.kanji, shown: writtenForm(plan.had) });
        done.add(r.line);
      } else {
        try {
          const w = await api.addFromDict(chosenList.id, plan.word);
          if (w.lists.length > 1) out.joined++;
          else out.added++;
          words.push({ id: w.id, written: w.kanji, shown: writtenForm(w) });
          done.add(r.line);
        } catch (e) {
          out.failed.push(`${r.line}: ${(e as Error).message}`);
        }
      }
      setAdding({ done: i + 1, total: toAdd.length });
    }
    setRows((all) => all && all.map((r) => (done.has(r.line) ? { ...r, ticked: false } : r)));
    try {
      if (lesson) {
        // As with an import into a lesson: words written with none of its kanji are left out of it.
        const linked = words.filter((w) => lessonsUsing(w.written, [lesson]).length > 0);
        const { linked: n } = linked.length ? await api.linkLessonWords(linked.map((w) => ({ lessonId: lesson.id, wordId: w.id }))) : { linked: 0 };
        out.lesson = { linked: n, skipped: words.filter((w) => !linked.includes(w)).map((w) => w.shown) };
      }
      if (list === null && lessonId === null) update({ addList: chosenList.id });
      setInList(await api.listWords(chosenList.id));
    } catch (e) {
      setError((e as Error).message);
    }
    setOutcome(out);
    setAdding(null);
  }

  const addButton = (
    <button className="button button--primary" disabled={lookingUp || adding !== null || !inList || toAdd.length === 0} onClick={addAll}>
      {adding ? 'Adding…' : `Add ${plural(toAdd.length, 'word')}`}
    </button>
  );

  return (
    <div className="stack">
      {lesson ? (
        <a href={lessonHref(lesson.id)} className="link-button link-button--back">
          ‹ {lessonHeading(lesson)}
        </a>
      ) : list !== null ? (
        <BackToList list={list} />
      ) : (
        <a href={dictHref()} className="link-button link-button--back">
          ← Dictionary
        </a>
      )}
      <h1>Add many words</h1>
      {lesson && (
        <Notice>
          <p data-testid="add-many-lesson">
            Into {lessonTitle(lesson)}: the words are linked to this lesson, the ones you already have too. Words written with none of the lesson's kanji are
            left out of it.
          </p>
        </Notice>
      )}

      {rows === null ? (
        <>
          <label className="field">
            <span>One word per line: kanji, kana, romaji or English</span>
            <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'駐車\n無休\nむり\nfull train'} lang="ja" />
          </label>
          <p className="muted small">Each line is looked up in the dictionary; you then check the entry it found before adding. Up to {MAX_LINES} lines at a time.</p>
          <button className="button button--primary" disabled={!wordLines(text).words.length} onClick={lookUp}>
            Look them up
          </button>
        </>
      ) : (
        <>
          <label className="field">
            <span>To list</span>
            <select value={listId ?? ''} onChange={(e) => setListId(Number(e.target.value))} disabled={!lists || adding !== null}>
              {lists?.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          {lists?.length === 0 && <Notice kind="error">Every list is archived. Make a list in Lists first.</Notice>}
          {more > 0 && <Notice>Only the first {MAX_LINES} lines were looked up; add the other {plural(more, 'word')} next time.</Notice>}
          <div className="row">
            {addButton}
            <button
              type="button"
              className="button"
              disabled={adding !== null}
              onClick={() => {
                setRows(null);
                setOutcome(null);
                if (outcome) setText('');
              }}
            >
              {outcome ? 'Add more words' : 'Change the words'}
            </button>
          </div>
          {adding && <Progress done={adding.done} total={adding.total} />}
          {outcome && chosenList && <OutcomeNotice outcome={outcome} listName={chosenList.name} lesson={lesson} />}
          <ul className="stack add-many" aria-label="Words to add">
            {rows.map((r, i) => {
              const plan = planFor(r);
              const others = r.results ? { ...r.results, entries: r.results.entries.filter((e) => e.seq !== r.seq) } : null;
              return (
                <li key={r.line} className="add-many__row stack stack--tight" data-testid="add-many-row">
                  <label className="toggle add-many__line">
                    <input
                      type="checkbox"
                      checked={r.ticked && plan !== null}
                      disabled={plan === null || adding !== null || (plan.had !== null && !lesson)}
                      onChange={(e) => setRow(i, { ticked: e.target.checked })}
                      aria-label={`Add ${r.line}`}
                    />
                    <span lang="ja">{r.line}</span>
                  </label>
                  {r.error ? (
                    <Notice kind="error">{r.error}</Notice>
                  ) : r.results === null ? (
                    <p className="muted small">Looking it up…</p>
                  ) : plan === null ? (
                    <p className="muted small">
                      Nothing found. <a href={dictHref({ q: r.line, list: listId })}>Search the dictionary</a> for another way to write it.
                    </p>
                  ) : (
                    <>
                      <DictResults
                        results={{ ...r.results, entries: [plan.entry] }}
                        label={`Entry for ${r.line}`}
                        open={r.open ? plan.entry.seq : null}
                        onOpen={(seq) => setRow(i, { open: seq !== null })}
                        detail={(e) => (
                          <div className="word-editor">
                            <SenseList senses={e.senses} />
                          </div>
                        )}
                        mineLabel={(m) => (m.listName ? `in ${m.listName}` : 'yours')}
                      />
                      <p className="muted small" data-testid="add-many-note">
                        {plan.had
                          ? `Already in ${chosenList?.name ?? 'this list'}${lesson ? '; linked to the lesson if ticked.' : '.'}`
                          : plan.mine
                            ? `You have it${plan.mine.listName ? ` in ${plan.mine.listName}` : ''}; it joins ${chosenList?.name ?? 'this list'} with its progress.`
                            : `Adds ${writtenForm(plan.word)}${plan.word.kanji ? '' : ` (in kana)`}: ${plan.word.coreMeaning}`}
                      </p>
                      {others && others.entries.length > 0 && (
                        <details key={r.seq} className="add-many__others">
                          <summary>Pick another ({others.entries.length})</summary>
                          <DictResults
                            results={others}
                            label={`Other entries for ${r.line}`}
                            open={r.peek}
                            onOpen={(peek) => setRow(i, { peek })}
                            detail={(e) => (
                              <div className="word-editor stack stack--tight">
                                <SenseList senses={e.senses} />
                                <button type="button" className="button button--primary" onClick={() => setRow(i, { seq: e.seq, ticked: true, open: false, peek: null })}>
                                  Use this one
                                </button>
                              </div>
                            )}
                            mineLabel={(m) => (m.listName ? `in ${m.listName}` : 'yours')}
                          />
                        </details>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {/* A long list ends with the button too, so it's there once you've checked the last word. */}
          {rows.length > 5 && <div className="row">{addButton}</div>}
        </>
      )}
      {error && <Notice kind="error">{error}</Notice>}
    </div>
  );
}

function OutcomeNotice({ outcome, listName, lesson }: { outcome: Outcome; listName: string; lesson: LessonDetail | null }) {
  const parts = [
    outcome.added > 0 && `added ${plural(outcome.added, 'word')} to ${listName}`,
    outcome.joined > 0 && `put ${plural(outcome.joined, 'word')} you had in other lists in it too`,
    outcome.had > 0 && `${plural(outcome.had, 'word was', 'words were')} in it already`,
  ].filter(Boolean);
  return (
    <Notice kind={outcome.failed.length ? 'error' : 'success'}>
      <p data-testid="add-many-result">{parts.length ? `${parts.join(', ')}.`.replace(/^./, (c) => c.toUpperCase()) : 'Nothing was added.'}</p>
      {outcome.lesson && lesson && (
        <p data-testid="add-many-lesson-result">
          Linked <strong>{outcome.lesson.linked}</strong> to {lessonName(lesson.label)}
          {outcome.lesson.skipped.length > 0 && (
            <>
              ; left out <span lang="ja">{outcome.lesson.skipped.join('、')}</span> (none of the lesson's kanji)
            </>
          )}
          . <a href={lessonHref(lesson.id)}>Back to the lesson</a>
        </p>
      )}
      {outcome.failed.length > 0 && (
        <ul>
          {outcome.failed.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
      {outcome.added > 0 && <p className="small">New words wait for a page.</p>}
    </Notice>
  );
}
