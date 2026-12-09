import { useEffect, useState } from 'react';
import { api, writtenForm, type ListSummary, type ListWord } from '../api';

/**
 * The lists a word is in, to tick (Mikita, 9 Dec: "it should be possible to
 * keep word in multiple lists"; its progress is the word's, whichever list
 * shows it). In a word's editor and under a dictionary entry you have. A
 * word stays in at least one list, and in the list of the page it's on.
 * Archived lists show only while the word is in one.
 */
export function WordLists({
  word: given,
  wordId,
  onChange,
  onError,
}: {
  /** The word, when the caller has it already. */
  word?: ListWord;
  wordId: number;
  /** The word as it is now, and what changed ("Took 夜 out of Manga."). */
  onChange?: (word: ListWord, message: string) => void;
  onError: (message: string) => void;
}) {
  const [word, setWord] = useState<ListWord | null>(given ?? null);
  const [lists, setLists] = useState<ListSummary[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([api.lists(), given ? Promise.resolve(given) : api.word(wordId)]).then(
      ([l, w]) => {
        if (!live) return;
        setLists(l);
        setWord(w);
      },
      (e: Error) => live && onError(e.message),
    );
    return () => {
      live = false;
    };
  }, [wordId]);
  useEffect(() => {
    if (given) setWord(given);
  }, [given]);

  if (!word || !lists) return null;
  const shown = lists.filter((l) => !l.archived || word.lists.includes(l.id));
  const names = shown.filter((l) => word.lists.includes(l.id)).map((l) => l.name);
  const onPageFrom = word.status === 'on_page' ? word.listId : null;

  const toggle = async (list: ListSummary, member: boolean) => {
    // Ticked at once; the server's answer confirms it, or puts it back.
    const before = word;
    setWord({ ...word, lists: member ? [...word.lists, list.id] : word.lists.filter((id) => id !== list.id) });
    setBusy(true);
    try {
      const changed = await api.setWordList(word.id, list.id, member);
      setWord(changed);
      onChange?.(changed, member ? `${writtenForm(changed)} is in ${list.name} too.` : `Took ${writtenForm(changed)} out of ${list.name}.`);
    } catch (e) {
      setWord(before);
      onError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <details className="word-lists" data-testid="word-lists">
      <summary>
        In {names.length === 1 ? 'list' : 'lists'}: {names.join(', ')}
      </summary>
      <fieldset className="plain-fieldset stack stack--tight" aria-label="Lists it's in">
        <p className="small muted">Its progress is the same in every list it's in.</p>
        {shown.map((l) => {
          const member = word.lists.includes(l.id);
          const locked = member && (word.lists.length === 1 || l.id === onPageFrom);
          return (
            <label key={l.id} className="toggle">
              <input type="checkbox" checked={member} disabled={busy || locked || (!member && l.archived)} onChange={() => toggle(l, !member)} />
              {l.name}
              {l.archived && <span className="small muted"> (archived)</span>}
              {member && l.id === onPageFrom && <span className="small muted"> (its page is from here)</span>}
            </label>
          );
        })}
      </fieldset>
    </details>
  );
}
