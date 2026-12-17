import { useEffect, useState } from 'react';
import { api } from '../api';
import { plural } from './ui';

// The way into kanji review (#/kanji-review), with how many kanji are due
// today: on the kanji courses screen, once a kanji is introduced (Home has a tile).

export function KanjiReviewLink() {
  const [count, setCount] = useState<{ due: number; introduced: number } | null>(null);
  useEffect(() => {
    // Only a way in: when it can't load, it isn't shown.
    api.kanjiReviewCount().then(setCount, () => undefined);
  }, []);
  if (!count || count.introduced === 0) return null;
  return (
    <a href="#/kanji-review" className={`button button--wide${count.due > 0 ? ' button--primary' : ''}`} data-testid="kanji-review-link">
      {count.due > 0 ? `Review ${plural(count.due, 'kanji', 'kanji')}` : 'Kanji review: none due today'}
    </a>
  );
}
