import { useEffect, useState } from 'react';
import { api } from '../api';

// How many kanji are due for review (#/kanji-review): for Today's daily
// review, and to go on from the words of it to the kanji.

/**
 * How many kanji are due today: undefined while loading, null when it can't
 * load (only a way in, so kanji are left out) or before any kanji is
 * introduced.
 */
export function useKanjiReviewCount() {
  const [count, setCount] = useState<{ due: number; introduced: number } | null | undefined>(undefined);
  useEffect(() => {
    api.kanjiReviewCount().then(setCount, () => setCount(null));
  }, []);
  return count && count.introduced === 0 ? null : count;
}
