import { useId, useState } from 'react';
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

/** A rarer way to count a wrong answer, offered in the menu beside Continue. */
export interface OtherWay {
  label: string;
  onPick: () => void;
  testId?: string;
}

/**
 * A wide button with a menu of rarer choices beside it, as GitHub's merge
 * button: the usual choice is one tap, the others sit behind the arrow
 * instead of as links under it (Mikita, 28 Dec). With no others it's a
 * plain wide button.
 */
export function SplitButton({ className, label, disabled, onClick, others }: { className: string; label: string; disabled: boolean; onClick: () => void; others: OtherWay[] }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  if (others.length === 0) {
    return (
      <button className={`button button--wide ${className}`} onClick={onClick} disabled={disabled}>
        {label}
      </button>
    );
  }
  return (
    <div className="split-button">
      <div className="split-button__row">
        <button className={`button split-button__main ${className}`} onClick={onClick} disabled={disabled}>
          {label}
        </button>
        <button
          className={`button split-button__toggle ${className}`}
          aria-label="Other ways to count it"
          aria-controls={menuId}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          disabled={disabled}
        >
          <span aria-hidden="true">▾</span>
        </button>
      </div>
      {open && (
        // A disclosure, not an ARIA menu: plain buttons that Tab reaches, shown under the arrow.
        <div className="split-button__menu" id={menuId}>
          {others.map((o) => (
            <button
              key={o.label}
              className="button split-button__item"
              data-testid={o.testId}
              disabled={disabled}
              onClick={() => {
                setOpen(false);
                o.onPick();
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** After a wrong answer: the only grade is Again, with any other ways to count it behind the arrow. */
export function AgainButton({
  intervals,
  showIntervals,
  sending,
  onAgain,
  others = [],
}: {
  intervals: GradeIntervals;
  showIntervals: boolean;
  sending: boolean;
  onAgain: () => void;
  others?: OtherWay[];
}) {
  return (
    <>
      <SplitButton className="button--again" label="Continue" disabled={sending} onClick={onAgain} others={others} />
      <p className="muted small grade-hint" data-testid="again-note">
        Counted as Again{showIntervals && <span data-testid="grade-intervals">: back in ~{formatInterval(intervals.again)}</span>}
      </p>
    </>
  );
}
