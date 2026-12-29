import { useEffect, useState } from 'react';
import { api } from '../api';
import { dictHref } from '../nav';
import type { FileWordShown } from '../../shared/fileWords';

// A file's words (a listening question's, a reading bubble's), the ones you
// have greyed. A word opens in the dictionary sheet over the screen, where
// it's added as any word is, to the list named for them unless you choose another.

/**
 * The list a file's words go to, by name, made the first time it's needed.
 * null when it's archived: the dictionary then offers your last list.
 */
export async function namedList(name: string): Promise<number | null> {
  // Names are told apart without case, as the database does.
  const find = async () => (await api.lists()).find((l) => l.name.toLowerCase() === name.toLowerCase());
  const found = await find();
  if (found) return found.archived ? null : found.id;
  try {
    return (await api.createList(name)).id;
  } catch (e) {
    // Made at the same time by another look at the words (StrictMode, a second tab).
    const made = await find();
    if (!made) throw e;
    return made.archived ? null : made.id;
  }
}

/**
 * The id of the list `name`, once some word needs it; null until then, or
 * when it can't be had. Looked up again when `version` changes (each load
 * of the words), as the list may have been archived meanwhile.
 */
export function useNamedList(name: string, needed: boolean, version = 0): number | null {
  const [list, setList] = useState<number | null>(null);
  useEffect(() => {
    // Without the list, a word still opens in the dictionary, which offers your last list.
    if (needed) namedList(name).then(setList, () => setList(null));
  }, [name, needed, version]);
  return list;
}

/** The words as links into the dictionary, with their meaning here when the file has one. */
export function WordChips({ words, list, testId }: { words: FileWordShown[]; list: number | null; testId?: string }) {
  return (
    <ul className="file-words">
      {words.map((w) => (
        <li key={`${w.word}|${w.reading}`} className={w.mine ? 'is-mine' : undefined} data-testid={testId}>
          <a href={dictHref({ q: w.word, list })} lang="ja">
            {w.word}
            {w.word !== w.reading && <span className="file-words__reading">{w.reading}</span>}
          </a>
          {w.meaning && <span className="small"> {w.meaning}</span>}
          {w.mine && <span className="muted small">{w.mine.listName ? ` in ${w.mine.listName}` : ' yours'}</span>}
        </li>
      ))}
    </ul>
  );
}
