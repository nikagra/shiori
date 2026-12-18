import { useEffect, useState } from 'react';
import { api } from '../api';

// How many kanji are due for review (#/kanji-review): for Today's daily
// review, and to go on from the words of it to the kanji.

/**
 * How many kanji are due today, or null while loading, when it can't load
 * (only a way in, so it isn't shown) and before any kanji is introduced.
 */
export function useKanjiReviewCount() {
  const [count, setCount] = useState<{ due: number; introduced: number } | null>(null);
  useEffect(() => {
    api.kanjiReviewCount().then(setCount, () => undefined);
  }, []);
  return count && count.introduced > 0 ? count : null;
}
