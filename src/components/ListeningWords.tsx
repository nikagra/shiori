import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { dictHref } from '../nav';
import { useOnSheetClosed } from './DictSheet';
import { Notice } from './ui';
import { LISTENING_LIST, type ListeningWordShown } from '../../shared/listening';

// After a listening question (src/screens/ListeningSession.tsx): its words
// from the test's file, to learn the ones you don't have (step 2 of
// "Listening, JLPT style"). A word opens in the dictionary sheet over the
// question, where it's added as any word is, to the Listening list unless you
// choose another (Mikita, 29 Dec).

/**
 * The list a question's words go to: Listening, made the first time it's
 * needed. null when it's archived: the dictionary then offers your last list.
 */
async function listeningList(): Promise<number | null> {
  // Names are told apart without case, as the database does.
  const find = async () => (await api.lists()).find((l) => l.name.toLowerCase() === LISTENING_LIST.toLowerCase());
  const found = await find();
  if (found) return found.archived ? null : found.id;
  try {
    return (await api.createList(LISTENING_LIST)).id;
  } catch (e) {
    // Made at the same time by another look at the words (StrictMode, a second tab).
    const made = await find();
    if (!made) throw e;
    return made.archived ? null : made.id;
  }
}

export function ListeningWords({ questionId }: { questionId: number }) {
  const [words, setWords] = useState<ListeningWordShown[] | null>(null);
  const [list, setList] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.listeningWords(questionId).then(
      (found) => {
        setError(null);
        setWords(found);
        // Without the list, a word still opens in the dictionary, which offers your last list.
        if (found.some((w) => !w.mine)) listeningList().then(setList, () => setList(null));
      },
      (e: Error) => setError(e.message),
    );
  }, [questionId]);
  useEffect(load, [load]);
  // A word added in the sheet shows as yours once it closes.
  useOnSheetClosed(load);

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!words?.length) return null;
  const toLearn = words.filter((w) => !w.mine).length;
  return (
    <div className="stack stack--tight" data-testid="listening-words">
      <h3>Words</h3>
      <p className="muted small">
        {toLearn ? `Tap one you'd like to learn to add it${list !== null ? ` to ${LISTENING_LIST}` : ''}.` : 'You have every word of this question.'}
      </p>
      <ul className="listening-words">
        {words.map((w) => (
          <li key={`${w.word}|${w.reading}`} className={w.mine ? 'is-mine' : undefined} data-testid="listening-word">
            <a href={dictHref({ q: w.word, list })} lang="ja">
              {w.word}
              {w.word !== w.reading && <span className="listening-words__reading">{w.reading}</span>}
            </a>
            {w.mine && <span className="muted small">{w.mine.listName ? ` in ${w.mine.listName}` : ' yours'}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
