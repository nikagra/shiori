import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useOnSheetClosed } from './DictSheet';
import { useNamedList, WordChips } from './FileWords';
import { Notice } from './ui';
import { LISTENING_LIST, type ListeningWordShown } from '../../shared/listening';

// After a listening question (src/screens/ListeningSession.tsx): its words
// from the test's file, to learn the ones you don't have (step 2 of
// "Listening, JLPT style"), to the Listening list unless you choose another
// (Mikita, 29 Dec).

export function ListeningWords({ questionId }: { questionId: number }) {
  const [words, setWords] = useState<ListeningWordShown[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const list = useNamedList(LISTENING_LIST, !!words?.some((w) => !w.mine), version);

  const load = useCallback(() => {
    api.listeningWords(questionId).then(
      (found) => {
        setError(null);
        setWords(found);
        setVersion((v) => v + 1);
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
      <WordChips words={words} list={list} testId="listening-word" />
    </div>
  );
}
