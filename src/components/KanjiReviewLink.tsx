import { useEffect, useState } from 'react';
import { api } from '../api';
import { plural } from './ui';

// The way into kanji review (#/kanji-review), with how many kanji are due
// today: on the kanji courses screen, once a kanji is introduced (Home has a tile).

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

export function KanjiReviewLink() {
  const count = useKanjiReviewCount();
  if (!count) return null;
  return (
    <a href="#/kanji-review" className={`button button--wide${count.due > 0 ? ' button--primary' : ''}`} data-testid="kanji-review-link">
      {count.due > 0 ? `Review ${plural(count.due, 'kanji', 'kanji')}` : 'Kanji review: none due today'}
    </a>
  );
}
