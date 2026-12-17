import { useEffect, useState } from 'react';
import { api, type ListSummary, type MyEntryWord } from '../api';
import { Notice } from './ui';
import { useSettings } from '../settings';
import { firstOpenList } from '../../shared/lists';
import { defaultWord, headPair, pairs, type DictEntry } from '../../shared/dictionary';

// Adding a dictionary entry to a list, where it waits for a page: under the
// entry, once you've read it (look up first, add second).

export const ALL_ARCHIVED = 'Every list is archived. Make a list in Lists first.';

/**
 * The list to add to and the word as you'll learn it. `listId` is the list
 * you came from (a list's "Add a word"); otherwise the last list you added a
 * word to from the dictionary on its own (Settings' `addList`).
 */
export function AddToList({ entry, listId, onAdded }: { entry: DictEntry; listId: number | null; onAdded: (word: MyEntryWord, message: string) => void }) {
  const [settings, update] = useSettings();
  const [lists, setLists] = useState<ListSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosenId, setChosenId] = useState(listId ?? settings.addList);

  useEffect(() => {
    api.lists().then(setLists, (e: Error) => setError(e.message));
  }, []);

  if (!lists) return error ? <Notice kind="error">{error}</Notice> : <p className="muted">Loading…</p>;
  const open = lists.filter((l) => !l.archived);
  const chosen = open.find((l) => l.id === firstOpenList(open, chosenId));
  if (!chosen) return <Notice kind="error">{ALL_ARCHIVED}</Notice>;

  return (
    <div className="stack stack--tight">
      <label className="field">
        <span>To list</span>
        <select
          value={chosen.id}
          onChange={(e) => setChosenId(Number(e.target.value))}
        >
          {open.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <AddForm
        entry={entry}
        listName={chosen.name}
        onAdd={async (word) => {
          try {
            const w = await api.addFromDict(chosen.id, word);
            setError(null);
            if (listId === null) update({ addList: chosen.id });
            // A word you had already (not yet linked to this entry) joins the list with its progress.
            const had = w.lists.length > 1;
            onAdded(
              { id: w.id, dictSeq: entry.seq, kana: w.kana, kanji: w.kanji, status: w.status, listId: w.listId, listName: had ? null : chosen.name },
              had ? `You had ${w.kanji ?? w.kana} already; it's in ${chosen.name} now too.` : `Added ${w.kanji ?? w.kana} to ${chosen.name}. It waits for a page.`,
            );
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      />
      {error && <Notice kind="error">{error}</Notice>}
    </div>
  );
}

/** The word as you'll learn it: which spelling, kana only or not, and the meaning. */
function AddForm({
  entry,
  listName,
  onAdd,
}: {
  entry: DictEntry;
  listName: string;
  onAdd: (word: { dictSeq: number; kanji: string | null; kana: string; coreMeaning: string }) => Promise<void>;
}) {
  const choices = pairs(entry);
  const head = headPair(entry);
  const [pick, setPick] = useState(Math.max(0, choices.findIndex(([k, r]) => k === head[0] && r === head[1])));
  const [kanji, kana] = choices[pick] ?? head;
  // Words usually written in kana are added in kana, unless you say otherwise.
  const [inKana, setInKana] = useState(() => defaultWord(entry, [kanji, kana]).inKana);
  const [meaning, setMeaning] = useState(() => defaultWord(entry, [kanji, kana]).coreMeaning);
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="stack stack--tight"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onAdd({ dictSeq: entry.seq, kanji: inKana ? null : kanji, kana, coreMeaning: meaning.trim() });
        setBusy(false);
      }}
    >
      {choices.length > 1 && (
        <label className="field">
          <span>Spelling</span>
          <select
            lang="ja"
            value={pick}
            onChange={(e) => {
              const i = Number(e.target.value);
              setPick(i);
              const word = defaultWord(entry, choices[i]);
              setMeaning(word.coreMeaning);
              setInKana(word.inKana);
            }}
          >
            {choices.map(([k, r], i) => (
              <option key={i} value={i}>
                {k ? `${k}（${r}）` : r}
              </option>
            ))}
          </select>
        </label>
      )}
      {kanji && (
        <label className="toggle">
          <input type="checkbox" checked={inKana} onChange={(e) => setInKana(e.target.checked)} />
          <span>
            Learn it in kana only (<span lang="ja">{kana}</span>)
          </span>
        </label>
      )}
      <label className="field">
        <span>Meaning to learn</span>
        <input value={meaning} onChange={(e) => setMeaning(e.target.value)} required autoComplete="off" />
      </label>
      <button className="button button--primary" disabled={busy || !meaning.trim()}>
        Add to {listName}
      </button>
    </form>
  );
}
