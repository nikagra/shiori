import { useRef, useState } from 'react';
import { api } from '../api';
import { AGAIN } from '../components/Grades';
import { PairBoxes, PairMeanings, PairShown } from '../components/PairAnswer';
import { ReviewGrades, ReviewHeader, RetryBadge, RevealButtons, useReviewKeys, useReviewSession, useSaveGrade } from '../components/ReviewSession';
import { Notice, plural } from '../components/ui';
import { checkPair, PAIR_SIDE_LABELS, PAIRS_PER_GO, type PairReviewItem, type PairTyped } from '../../shared/pairReview';
import { BLANK, PAIR_SIDES, sentencesOf } from '../../shared/pairs';

// Pair review (#/pair-review; shared/pairReview.ts): today's pairs, one side
// each, as Mikita's notepad asks them both ways. The pair shown in its
// order, recall its meanings and show them; or its meanings shown, type the
// pair in its order. The last part of Today's daily review, and on its own
// from the Pairs tab. A missed pair comes back later in the session as
// practice (not graded), as words and kanji do.

type SessionPair = PairReviewItem & { retry?: number };

export function PairReview() {
  const { items, item, position, total, left, graded, error, setError, showIntervals, load, next } = useReviewSession<SessionPair>(api.pairReview);

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!items) return <p className="muted">Loading…</p>;

  if (!item) {
    return (
      <div className="stack">
        <h1>Pair review</h1>
        <Notice kind="success">
          <p data-testid="pair-review-done">{graded > 0 ? `Done: ${plural(graded, 'pair')} reviewed.` : 'No pairs to review right now.'}</p>
        </Notice>
        {left > 0 ? (
          <button className="button button--primary" onClick={load}>
            Continue with the next {Math.min(PAIRS_PER_GO, left)}
          </button>
        ) : (
          <p className="muted small">Pairs start review the day after you learn their group in a set.</p>
        )}
        <a className="button" href="#/">
          Back to Today
        </a>
      </div>
    );
  }

  return (
    <div className="stack">
      <ReviewHeader title="Pair review" position={position} total={total} />
      <PairCard key={`${item.cardId}:${item.retry ?? 0}`} item={item} showIntervals={showIntervals} onError={setError} onNext={(again) => next(again ? item : undefined)} />
    </div>
  );
}

function PairCard({ item, showIntervals, onError, onNext }: { item: SessionPair; showIntervals: boolean; onError: (message: string) => void; onNext: (again: boolean) => void }) {
  const { pair, side } = item;
  const typedSide = side === 'pair';
  const retry = Boolean(item.retry);
  const [shown, setShown] = useState(false);
  const [typed, setTyped] = useState<(PairTyped & { typo: boolean }) | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const { sending, saveError, save } = useSaveGrade(onError);
  const started = useRef(Date.now());
  const answered = typedSide ? typed !== null || gaveUp : shown;
  const passed = !gaveUp && (typedSide ? typed !== null && (typed.correct || typed.typo) : true);

  const reveal = () => setShown(true);
  const dontKnow = () => {
    setGaveUp(true);
    setShown(true);
  };
  const grade = async (rating: number) => {
    if (sending) return;
    if (retry) return onNext(rating === AGAIN);
    const sent = await save(() =>
      api.submitPairReview(item.cardId, {
        rating,
        answer: typed && !gaveUp ? `${typed.typed.first}・${typed.typed.second}` : undefined,
        correct: typed && !gaveUp ? typed.correct || typed.typo : undefined,
        durationMs: Date.now() - started.current,
        due: item.due,
      }),
    );
    if (sent.ok) onNext(rating === AGAIN);
  };
  useReviewKeys({ answered, passed, retry, revealable: !typedSide, onReveal: reveal, onDontKnow: dontKnow, onGrade: grade });

  const sentences = PAIR_SIDES.flatMap((s) => sentencesOf(pair, s).slice(0, 1));
  return (
    <>
      <article className="card flash stack" data-testid="pair-review-card" data-side={side}>
        {retry && <RetryBadge />}
        {typedSide ? (
          <>
            <span className="flash__kind">Type the pair in its order</span>
            <PairMeanings pair={pair} />
          </>
        ) : (
          <>
            <span className="flash__kind">What do they mean?</span>
            <PairShown pair={pair} />
          </>
        )}
        {answered && (
          <div className="flash__answer stack stack--tight" data-testid="pair-review-answer">
            {typedSide ? (
              <>
                {typed && !gaveUp && (
                  <p className={`result ${typed.correct || typed.typo ? 'result--right' : 'result--wrong'}`} data-testid="typed-result">
                    {typed.correct ? 'Correct' : typed.typo ? 'Counted as correct' : 'Not quite'}
                  </p>
                )}
                <PairShown pair={pair} typed={gaveUp ? null : typed} />
              </>
            ) : (
              <PairMeanings pair={pair} />
            )}
            {pair.hook && <p className="muted small">{pair.hook}</p>}
            {sentences.map((s) => (
              <p key={s.side} lang="ja" className="pair-use small">
                {s.sentence.replace(BLANK, s.answer)}
                {s.hint && <span className="muted"> ({s.hint})</span>}
              </p>
            ))}
          </div>
        )}
      </article>
      {typedSide && !answered && <PairBoxes pair={pair} onCheck={(t) => setTyped({ ...checkPair(pair, t), typo: false })} />}
      {!answered && <RevealButtons onDontKnow={dontKnow} onReveal={typedSide ? undefined : reveal} />}
      {answered && (
        <ReviewGrades
          retry={retry}
          passed={passed}
          revealable={!typedSide}
          intervals={item.intervals}
          showIntervals={showIntervals}
          sending={sending}
          saveError={saveError}
          what={PAIR_SIDE_LABELS[side].toLowerCase()}
          onGrade={grade}
          onTypo={typedSide && typed && !passed && !gaveUp ? () => setTyped({ ...typed, typo: true }) : undefined}
        />
      )}
    </>
  );
}
