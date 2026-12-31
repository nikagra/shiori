import { useEffect, useState } from 'react';
import { api } from '../api';
import { listeningExamHref, listeningGoHref } from '../nav';
import { plural } from './ui';
import { listeningStreak, LISTENING_PER_DAY, type ListeningToday } from '../../shared/listening';

// Today's listening, on Today and the Listening tab (Mikita, 22 Dec 2026: a
// regular habit, so the next N4 isn't a gamble): the day's few questions
// behind one button, and the days in a row you've done them.

/** "4 days in a row", from when you answered lately. */
export function ListeningStreak({ answeredAt }: { answeredAt: readonly string[] }) {
  const days = listeningStreak(answeredAt, new Date());
  return (
    <p className="muted small" data-testid="listening-streak">
      {days > 0 ? `${plural(days, 'day')} in a row` : `Do ${LISTENING_PER_DAY} a day to start a streak`}
    </p>
  );
}

/** Today's listening: undefined while loading, null when it can't load (Today then leaves it out). A new `version` loads it again. */
export function useListeningToday(version = 0) {
  const [day, setDay] = useState<ListeningToday | null | undefined>(undefined);
  useEffect(() => {
    api.listeningToday().then(setDay, () => setDay(null));
  }, [version]);
  return day;
}

/** The day's questions behind one button, or done for today with "3 more". */
export function ListeningCard({ day }: { day: ListeningToday }) {
  const toDo = day.questions.length;
  return (
    <section className="card stack stack--tight" aria-label="Listening" data-testid="listening-card">
      <h2>Listening</h2>
      {toDo > 0 ? (
        <a className="button button--primary button--wide" href={listeningGoHref()} data-testid="listening-start">
          Listen: {plural(toDo, 'question')}
        </a>
      ) : day.left > 0 ? (
        <p className="row row--between">
          <span data-testid="listening-today-done">Done for today.</span>
          <a href={listeningGoHref(LISTENING_PER_DAY)} data-testid="listening-more">
            {LISTENING_PER_DAY} more
          </a>
        </p>
      ) : day.leftAll > 0 ? (
        <p data-testid="listening-level-done">
          Every {day.level} question is answered. <a href="#/listening">Choose another level</a>.
        </p>
      ) : (
        <p data-testid="listening-all-done">
          Every question is answered. <a href="#/listening">Add another test</a>.
        </p>
      )}
      {day.exam && (
        <p data-testid="listening-exam-due">
          <a href={listeningExamHref()}>{day.exam === 'going' ? 'Go on with your exam' : 'An exam is due: a whole test, timed'}</a>
        </p>
      )}
      <ListeningStreak answeredAt={day.answeredAt} />
    </section>
  );
}
