import { formatInterval, type GradeIntervals } from '../../shared/study';

// The grade buttons of a review, shared by word review and kanji review:
// Again, Hard, Good and Easy with when each brings the card back, or, after
// a wrong answer, Continue (counted as Again).

// FSRS grades (Rating in ts-fsrs). Spelled out so the client bundle needn't load the scheduler.
export const AGAIN = 1;
export const HARD = 2;
export const GOOD = 3;
export const EASY = 4;

export function GradeButtons({
  intervals,
  showIntervals,
  sending,
  capped = false,
  what = 'the word',
  onGrade,
}: {
  intervals: GradeIntervals;
  /** A line under the buttons with when each grade brings it back. */
  showIntervals: boolean;
  sending: boolean;
  /** Only Again and Hard (a hint was used). */
  capped?: boolean;
  /** What comes back: "the word", "the kanji's meaning". */
  what?: string;
  onGrade: (rating: number) => void;
}) {
  return (
    <>
      <div className="grade-row" data-testid="grade-row">
        <button className="button button--again" onClick={() => onGrade(AGAIN)} disabled={sending}>
          Again
        </button>
        <button className="button button--hard" onClick={() => onGrade(HARD)} disabled={sending}>
          Hard
        </button>
        <button className="button button--good" onClick={() => onGrade(GOOD)} disabled={sending || capped}>
          Good
        </button>
        <button className="button button--easy" onClick={() => onGrade(EASY)} disabled={sending || capped}>
          Easy
        </button>
      </div>
      {showIntervals && (
        <>
          <div className="grade-row grade-intervals" data-testid="grade-intervals" aria-label={`When ${what} comes back`}>
            {(['again', 'hard', 'good', 'easy'] as const).map((g) => (
              <span key={g}>
                <span className="approx">~</span>
                {formatInterval(intervals[g])}
              </span>
            ))}
          </div>
          <p className="muted small grade-hint">
            When {what} comes back after each grade. <a href="#/settings/grading">How grading works</a>
          </p>
        </>
      )}
    </>
  );
}

/** After a wrong answer: the only grade is Again. */
export function AgainButton({ intervals, showIntervals, sending, onAgain }: { intervals: GradeIntervals; showIntervals: boolean; sending: boolean; onAgain: () => void }) {
  return (
    <>
      <button className="button button--again button--wide" onClick={onAgain} disabled={sending}>
        Continue
      </button>
      <p className="muted small grade-hint" data-testid="again-note">
        Counted as Again{showIntervals && <span data-testid="grade-intervals">: back in ~{formatInterval(intervals.again)}</span>}
      </p>
    </>
  );
}
