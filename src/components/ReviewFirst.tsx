import { useEffect, useState } from 'react';
import { api } from '../api';
import { Notice, plural } from './ui';

/**
 * A gentle nudge, never a block: practising words just before reviewing them
 * makes review grade minutes-old recall, so FSRS thinks they are stronger
 * than they are and brings them back too late (Mikita, 15 Nov). Shown only
 * while reviews are due; quiet if the count can't be loaded.
 */
export function ReviewFirst() {
  const [due, setDue] = useState(0);
  useEffect(() => {
    api.stats().then(
      (s) => setDue(s.reviewsDue),
      () => undefined,
    );
  }, []);
  if (due === 0) return null;
  return (
    <Notice>
      <p data-testid="review-first">
        You have {plural(due, 'review')} due. <a href="#/review">Review first</a>, then practise: practice just before review makes words look better
        remembered than they are, so they come back too late.
      </p>
    </Notice>
  );
}
