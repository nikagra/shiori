import { useEffect, useRef, useState } from 'react';
import { api, writtenForm, type LessonDetail, type ListSummary, type ListWord, type MyEntryWord } from '../api';
import { DictResults, SenseList, type SearchResults } from '../components/DictSearch';
import { ALL_ARCHIVED } from '../components/AddToList';
import { Notice, plural, Progress } from '../components/ui';
import { useSettings } from '../settings';
import { dictHref, lessonHref } from '../nav';
import { BackToList } from './Dictionary';
import { IntoLessonNotice } from './Import';
import { mapLimit, MAX_LINES, sameWord, wordLines, wordToAdd, type WordToAdd } from '../../shared/bulkAdd';
import { lessonHeading, lessonName, lessonsUsing } from '../../shared/kanjiCourse';
import { firstOpenList } from '../../shared/lists';
import type { DictEntry } from '../../shared/dictionary';

// Adding many words at once (Mikita, 17 Dec, after Renshuu's list tool):
// paste one word per line, every line is looked up in the dictionary, each
// shows its best entry (another can be picked), and one button adds them
// all. A word you have joins the list with its progress; a word already in
// it is left as it is. Route: #/dict/many?list=…&lesson=…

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

/** What a row adds, and what you have of it already. */
interface Plan {
  entry: DictEntry;
  word: WordToAdd;
  /** Your word for this entry, whatever its spelling: it joins the list instead of a second copy. */
  mine: MyEntryWord | null;
  /** The word in the chosen list already. */
  had: ListWord | null;
  /** An earlier ticked line adds the same word. */
  sameAs: string | null;
  /** It's added (or, already in the list, linked to the lesson). */
  included: boolean;
}

interface Outcome {
  listName: string;
  added: number;
  joined: number;
  had: number;
  failed: string[];
  lesson: { linked: number; skipped: string[] } | { error: string } | null;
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
  /** Words past MAX_LINES, kept for the next go. */
  const [rest, setRest] = useState<string[]>([]);
  const [adding, setAdding] = useState<{ done: number; total: number } | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Which look-up is current: answers from one you left ("Change the words") are dropped. */
  const run = useRef(0);

  useEffect(() => {
    const into = lessonId === null ? Promise.resolve(null) : api.kanjiLesson(lessonId);
    Promise.all([api.lists(), into]).then(
      ([all, l]) => {
        const open = all.filter((x) => !x.archived);
        setLists(open);
        setLesson(l);
        // The list you came from, else the lesson's course list, else the last one you added to.
        setListId((picked) => picked ?? firstOpenList(open, list, l?.listId, settings.addList));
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

  async function lookUp() {
    const { words, rest } = wordLines(text);
    const mine = ++run.current;
    const setFound = (i: number, change: Partial<Row>) => run.current === mine && setRows((all) => all && all.map((r, j) => (j === i ? { ...r, ...change } : r)));
    setOutcome(null);
    setError(null);
    setRest(rest);
    setRows(words.map((line) => ({ line, results: null, error: null, seq: null, ticked: false, open: false, peek: null })));
    await mapLimit(words, PARALLEL, async (line, i) => {
      if (run.current !== mine) return;
      try {
        const found = await api.dictSearch(line);
        const seq = found.entries[0]?.seq ?? null;
        setFound(i, { results: { ...found, query: line }, seq, ticked: seq !== null });
      } catch (e) {
        setFound(i, { error: (e as Error).message });
      }
    });
  }

  const setRow = (i: number, change: Partial<Row>) => setRows((all) => all && all.map((r, j) => (j === i ? { ...r, ...change } : r)));

  // Each row's plan. Two lines for the same entry (いぬ and 犬) add it once: the first one ticked.
  const firstLine = new Map<number, string>();
  const plans: (Plan | null)[] = (rows ?? []).map((r) => {
    const entry = r.results?.entries.find((e) => e.seq === r.seq);
    if (!r.results || !entry) return null;
    const word = wordToAdd(entry, r.line);
    const mine = r.results.mine.find((m) => m.dictSeq === entry.seq) ?? null;
    const had = inList?.find((w) => w.id === mine?.id || sameWord(w, word)) ?? null;
    const sameAs = r.ticked ? (firstLine.get(entry.seq) ?? null) : null;
    if (r.ticked && sameAs === null) firstLine.set(entry.seq, r.line);
    // A word already in the list is only linked to the lesson, so without a lesson there's nothing to do for it.
    const included = r.ticked && sameAs === null && (!had || lesson !== null);
    return { entry, word, mine, had, sameAs, included };
  });
  const toAdd = (rows ?? []).flatMap((r, i) => (plans[i]?.included ? [{ row: r, plan: plans[i] }] : []));
  const lookingUp = rows?.some((r) => r.results === null && r.error === null) ?? false;

  async function addAll() {
    if (!chosenList || !inList) return;
    const out: Outcome = { listName: chosenList.name, added: 0, joined: 0, had: 0, failed: [], lesson: null };
    const words: { id: number; written: string | null; shown: string }[] = [];
    /** Lines done, unticked afterwards so a second tap doesn't go over them again. */
    const done = new Set<string>();
    setError(null);
    setAdding({ done: 0, total: toAdd.length });
    // One at a time: each new word takes the next place in the list.
    for (const [i, { row, plan }] of toAdd.entries()) {
      try {
        let w: Pick<ListWord, 'id' | 'kanji' | 'kana'>;
        if (plan.had) {
          out.had++;
          w = plan.had;
        } else if (plan.mine) {
          // Your word for this entry joins the list, whatever spelling you typed (為る for する).
          w = await api.setWordList(plan.mine.id, chosenList.id, true);
          out.joined++;
        } else {
          const added = await api.addFromDict(chosenList.id, plan.word);
          if (added.lists.length > 1) out.joined++;
          else out.added++;
          w = added;
        }
        words.push({ id: w.id, written: w.kanji, shown: writtenForm(w) });
        done.add(row.line);
      } catch (e) {
        out.failed.push(`${row.line}: ${(e as Error).message}`);
      }
      setAdding({ done: i + 1, total: toAdd.length });
    }
    if (lesson) {
      try {
        // As with an import into a lesson: words written with none of its kanji are left out of it.
        const linked = words.filter((w) => lessonsUsing(w.written, [lesson]).length > 0);
        const { linked: n } = linked.length ? await api.linkLessonWords(linked.map((w) => ({ lessonId: lesson.id, wordId: w.id }))) : { linked: 0 };
        out.lesson = { linked: n, skipped: words.filter((w) => !linked.includes(w)).map((w) => w.shown) };
      } catch (e) {
        // The words are in the list; ticked again, they are linked on the next tap.
        out.lesson = { error: (e as Error).message };
      }
    }
    if (!(out.lesson && 'error' in out.lesson)) setRows((all) => all && all.map((r) => (done.has(r.line) ? { ...r, ticked: false } : r)));
    if (list === null && lessonId === null && words.length > 0) update({ addList: chosenList.id });
    try {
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
      {lesson && <IntoLessonNotice lesson={lesson} lists={lists} testId="add-many-lesson" />}

      {rows === null ? (
        <>
          <label className="field">
            <span>One word per line: kanji, kana, romaji or English</span>
            <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={'駐車\n無休\nむり\nfull train'} lang="ja" />
          </label>
          <p className="muted small">Each word is looked up in the dictionary; you then check the entry it found before adding. Up to {MAX_LINES} words at a time.</p>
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
          {lists?.length === 0 && <Notice kind="error">{ALL_ARCHIVED}</Notice>}
          {rest.length > 0 && (
            <Notice>
              Only the first {MAX_LINES} words were looked up. The other {rest.length} wait in the box for your next go (Add more words).
            </Notice>
          )}
          <div className="row">
            {addButton}
            <button
              type="button"
              className="button"
              disabled={adding !== null}
              onClick={() => {
                run.current++;
                setRows(null);
                setOutcome(null);
                // After adding, the box keeps only the words still to look up.
                if (outcome) setText(rest.join('\n'));
              }}
            >
              {outcome ? 'Add more words' : 'Change the words'}
            </button>
          </div>
          {adding && <Progress done={adding.done} total={adding.total} />}
          {outcome && <OutcomeNotice outcome={outcome} lesson={lesson} />}
          <ul className="stack add-many" aria-label="Words to add">
            {rows.map((r, i) => (
              <AddRow key={r.line} row={r} plan={plans[i]} listId={listId} listName={chosenList?.name ?? 'this list'} lesson={lesson} busy={adding !== null} change={(c) => setRow(i, c)} />
            ))}
          </ul>
          {/* A long list ends with the button too, so it's there once you've checked the last word. */}
          {rows.length > 5 && <div className="row">{addButton}</div>}
        </>
      )}
      {error && <Notice kind="error">{error}</Notice>}
    </div>
  );
}

const mineLabel = (m: MyEntryWord) => (m.listName ? `in ${m.listName}` : 'yours');

/** One line: what you typed, the entry found, what adding does, and the other entries to pick from. */
function AddRow({
  row: r,
  plan,
  listId,
  listName,
  lesson,
  busy,
  change,
}: {
  row: Row;
  plan: Plan | null;
  listId: number | null;
  listName: string;
  lesson: LessonDetail | null;
  busy: boolean;
  change: (c: Partial<Row>) => void;
}) {
  const others = r.results ? { ...r.results, entries: r.results.entries.filter((e) => e.seq !== r.seq) } : null;
  let note = '';
  if (plan) {
    const mine = plan.mine;
    note = plan.sameAs
      ? `The same word as ${plan.sameAs} above.`
      : plan.had
        ? `Already in ${listName}${lesson ? '; linked to the lesson if ticked.' : '.'}`
        : mine
          ? `You have it${sameWord(mine, plan.word) ? '' : ` as ${writtenForm(mine)}`}${mine.listName ? ` in ${mine.listName}` : ''}; it joins ${listName} with its progress.`
          : `Adds ${writtenForm(plan.word)}${plan.word.kanji ? '' : ' (in kana)'}: ${plan.word.coreMeaning}`;
  }
  return (
    <li className="add-many__row stack stack--tight" data-testid="add-many-row">
      <label className="toggle add-many__line">
        <input
          type="checkbox"
          checked={plan?.included ?? false}
          disabled={plan === null || busy || plan.sameAs !== null || (plan.had !== null && !lesson)}
          onChange={(e) => change({ ticked: e.target.checked })}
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
            onOpen={(seq) => change({ open: seq !== null })}
            detail={(e) => (
              <div className="word-editor">
                <SenseList senses={e.senses} />
              </div>
            )}
            mineLabel={mineLabel}
          />
          <p className="muted small" data-testid="add-many-note">
            {note}
          </p>
          {others && others.entries.length > 0 && (
            <details key={r.seq} className="add-many__others">
              <summary>Pick another ({others.entries.length})</summary>
              <DictResults
                results={others}
                label={`Other entries for ${r.line}`}
                open={r.peek}
                onOpen={(peek) => change({ peek })}
                detail={(e) => (
                  <div className="word-editor stack stack--tight">
                    <SenseList senses={e.senses} />
                    <button type="button" className="button button--primary" onClick={() => change({ seq: e.seq, ticked: true, open: false, peek: null })}>
                      Use this one
                    </button>
                  </div>
                )}
                mineLabel={mineLabel}
              />
            </details>
          )}
        </>
      )}
    </li>
  );
}

function OutcomeNotice({ outcome, lesson }: { outcome: Outcome; lesson: LessonDetail | null }) {
  const parts = [
    outcome.added > 0 && `added ${plural(outcome.added, 'word')} to ${outcome.listName}`,
    outcome.joined > 0 && `put ${plural(outcome.joined, 'word')} you had in other lists in it too`,
    outcome.had > 0 && `${plural(outcome.had, 'word was', 'words were')} in it already`,
  ].filter(Boolean);
  const linkFailed = outcome.lesson !== null && 'error' in outcome.lesson;
  return (
    <Notice kind={outcome.failed.length || linkFailed ? 'error' : 'success'}>
      <p data-testid="add-many-result">{parts.length ? `${parts.join(', ')}.`.replace(/^./, (c) => c.toUpperCase()) : 'Nothing was added.'}</p>
      {outcome.lesson && lesson && (
        <p data-testid="add-many-lesson-result">
          {'error' in outcome.lesson ? (
            <>
              Couldn't link them to {lessonName(lesson.label)}: {outcome.lesson.error}. They are still ticked: tap Add again to link them.
            </>
          ) : (
            <>
              Linked <strong>{outcome.lesson.linked}</strong> to {lessonName(lesson.label)}
              {outcome.lesson.skipped.length > 0 && (
                <>
                  ; left out <span lang="ja">{outcome.lesson.skipped.join('、')}</span> (none of the lesson's kanji)
                </>
              )}
              . <a href={lessonHref(lesson.id)}>Back to the lesson</a>
            </>
          )}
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
