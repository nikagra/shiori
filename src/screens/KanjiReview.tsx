import { useCallback, useEffect, useRef, useState } from 'react';
import { bind, unbind } from 'wanakana';
import { api, ApiError } from '../api';
import { DrawingPad } from '../components/DrawingPad';
import { AGAIN, AgainButton, EASY, GOOD, GradeButtons, HARD } from '../components/Grades';
import { KanjiFacts } from '../components/KanjiFacts';
import { WritingPrompt } from '../components/KanjiQuestion';
import { StrokeOrder } from '../components/StrokeOrder';
import { Notice, plural, Progress, SaveStatus, SpeakButton, useKeys } from '../components/ui';
import { checkReadings, KANJI_PER_GO, kunParts, VECTOR_LABELS, type KanjiReviewCard, type KanjiReviewItem, type ReadingAnswer } from '../../shared/kanjiReview';
import { writingPrompt } from '../../shared/kanjiTest';
import { kunReading } from '../../shared/kanjiEntry';
import { retryAt } from '../../shared/pageSession';

// Kanji review (#/kanji-review; shared/kanjiReview.ts): today's kanji, one
// at a time, each asking its sides that are due: writing it first (from a
// word of yours in kana, the kanji boxed; when its readings are asked
// too, the word without its readings, so writing doesn't give them away:
// Mikita, 16 Dec), then, with the kanji shown, its
// meaning and its on and kun readings. Each side is graded on its own. A
// side missed comes back later in the session as practice (not graded),
// as word review does.

/** A kanji in this session; `retry`: its sides missed earlier, asked again as practice. */
type SessionKanji = KanjiReviewItem & { retry?: number };

export function KanjiReview() {
  const [items, setItems] = useState<SessionKanji[] | null>(null);
  const [total, setTotal] = useState(0);
  const [index, setIndex] = useState(0);
  const [graded, setGraded] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [showIntervals, setShowIntervals] = useState(true);
  useEffect(() => {
    api.study().then(
      (p) => setShowIntervals(p.showIntervals),
      () => undefined,
    );
  }, []);

  const load = useCallback(() => {
    setItems(null);
    api.kanjiReview().then(
      (q) => {
        setItems(q.items);
        setTotal(q.total);
        setIndex(0);
      },
      (e: Error) => setError(e.message),
    );
  }, []);
  useEffect(load, [load]);

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!items) return <p className="muted">Loading…</p>;

  const item = items[index];
  if (!item) {
    const left = total - items.filter((i) => !i.retry).length;
    return (
      <div className="stack">
        <h1>Kanji review</h1>
        <Notice kind="success">
          <p data-testid="kanji-review-done">{graded > 0 ? `Done: ${plural(graded, 'kanji', 'kanji')} reviewed.` : 'No kanji to review right now.'}</p>
        </Notice>
        {left > 0 ? (
          <button className="button button--primary" onClick={load}>
            Continue with the next {Math.min(KANJI_PER_GO, left)}
          </button>
        ) : (
          <p className="muted small">Kanji start review the day after their batch is introduced, or after “I know these” on a lesson.</p>
        )}
        <a className="button" href="#/kanji-courses">
          Kanji courses
        </a>
      </div>
    );
  }

  const done = index;
  return (
    <KanjiReviewCardView
      key={`${item.literal}:${item.retry ?? 0}`}
      item={item}
      position={done}
      total={done + (items.length - index)}
      showIntervals={showIntervals}
      onError={setError}
      onDone={(missed) => {
        if (missed.length) {
          const at = retryAt(index, items.length);
          setItems([...items.slice(0, at), { ...item, cards: missed, retry: (item.retry ?? 0) + 1 }, ...items.slice(at)]);
        }
        if (!item.retry) setGraded((g) => g + 1);
        setIndex((i) => i + 1);
      }}
    />
  );
}

/** One kanji: its due sides one after another. */
function KanjiReviewCardView({
  item,
  position,
  total,
  showIntervals,
  onDone,
  onError,
}: {
  item: SessionKanji;
  position: number;
  total: number;
  showIntervals: boolean;
  /** Every side answered; `missed`: the ones to ask again later today. */
  onDone: (missed: KanjiReviewCard[]) => void;
  onError: (message: string) => void;
}) {
  const [step, setStep] = useState(0);
  const missed = useRef<KanjiReviewCard[]>([]);
  const card = item.cards[step];
  const retry = Boolean(item.retry);
  // The kanji shows once writing it is behind you (or wasn't asked).
  const [written, setWritten] = useState(card.vector !== 'writing');

  const next = (again: boolean) => {
    if (again) missed.current.push(card);
    if (step + 1 < item.cards.length) {
      setStep(step + 1);
      setWritten(true);
    } else onDone(missed.current);
  };

  return (
    <div className="stack">
      <div className="row row--between">
        <h1>Kanji review</h1>
        <span className="muted">
          {position + 1} / {total}
        </span>
      </div>
      <Progress done={position} total={total} />
      <article className="card flash stack" data-testid="kanji-review-card" data-vector={card.vector}>
        {retry && (
          <span className="flash__retry" data-testid="retry-badge">
            Again today: practice, not graded
          </span>
        )}
        <p className="row kanji-review__sides" aria-label="Sides today">
          {item.cards.map((c, i) => (
            <span key={c.cardId} className={`badge${i === step ? ' badge--current' : i < step ? ' badge--done' : ''}`}>
              {VECTOR_LABELS[c.vector]}
            </span>
          ))}
        </p>
        {written && (
          <p className="kanji-question__kanji" lang="ja" data-testid="review-kanji">
            {item.literal}
          </p>
        )}
        <Side
          key={card.cardId}
          item={item}
          card={card}
          retry={retry}
          showIntervals={showIntervals}
          onRevealed={() => setWritten(true)}
          onError={onError}
          onNext={next}
        />
      </article>
    </div>
  );
}

/** One side of a kanji: the question, the answer, and its grade. */
function Side({
  item,
  card,
  retry,
  showIntervals,
  onRevealed,
  onError,
  onNext,
}: {
  item: SessionKanji;
  card: KanjiReviewCard;
  retry: boolean;
  showIntervals: boolean;
  /** Writing's answer is showing: the kanji can show. */
  onRevealed: () => void;
  onError: (message: string) => void;
  /** Graded (or practised); `again`: missed, so it comes back today. */
  onNext: (again: boolean) => void;
}) {
  const [shown, setShown] = useState(false);
  const [typed, setTyped] = useState<{ answers: ReadingAnswer[]; right: boolean; typo: boolean } | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [sending, setSending] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const started = useRef(Date.now());
  // A writing question gives one of your words in kana, a different one each time when there are several.
  const [word] = useState(() => item.words[Math.floor(Math.random() * item.words.length)]);
  const prompt = word ? writingPrompt(word, [item.literal]) : null;
  // Its readings are still to come: words are given without them (□長, village chief; 村長 without そんちょう), so they don't give the answer away.
  const readingsNext = item.cards.slice(item.cards.findIndex((c) => c.cardId === card.cardId) + 1).some((c) => c.vector === 'on' || c.vector === 'kun');
  // A kanji with no reading of its own in the word (明日: あした) is boxed with its neighbour: a square each.
  const toWrite = prompt ? Math.max(1, prompt.filter((p) => p.blank).reduce((n, p) => n + [...p.text].length, 0)) : 1;
  const reading = card.vector === 'on' || card.vector === 'kun';
  const asked = card.vector === 'on' ? item.readings.on : item.readings.kun;
  const answered = reading ? typed !== null : shown;
  const passed = !gaveUp && (reading ? typed !== null && (typed.right || typed.typo) : true);

  const reveal = () => {
    setShown(true);
    onRevealed();
  };
  const dontKnow = () => {
    setGaveUp(true);
    if (reading) setTyped({ answers: [], right: false, typo: false });
    else reveal();
  };

  const grade = async (rating: number) => {
    if (sending) return;
    if (retry) return onNext(rating === AGAIN);
    setSending(true);
    setSaveError(null);
    try {
      await api.submitKanjiReview(card.cardId, {
        rating,
        answer: typed && !gaveUp ? typed.answers.map((a) => a.typed).join(' ') : undefined,
        correct: typed && !gaveUp ? typed.right || typed.typo : undefined,
        durationMs: Date.now() - started.current,
        due: card.due,
      });
      onNext(rating === AGAIN);
    } catch (e) {
      if (e instanceof ApiError && e.refused) return onError(e.message);
      // Lost on the way: tapping the grade sends it again.
      setSaveError((e as Error).message);
      setSending(false);
    }
  };

  useKeys({
    Space: () => (!reading && !shown ? reveal() : undefined),
    Enter: () => (!reading && !shown ? reveal() : undefined),
    '1': () => (answered ? grade(AGAIN) : !reading ? dontKnow() : undefined),
    '2': () => (answered && passed ? grade(retry ? GOOD : HARD) : undefined),
    '3': () => (answered && passed && !retry ? grade(GOOD) : undefined),
    '4': () => (answered && passed && !retry ? grade(EASY) : undefined),
  });

  const question =
    card.vector === 'writing' ? (
      <>
        <span className="flash__kind">Write the kanji</span>
        {prompt ? (
          <>
            <WritingPrompt prompt={prompt} readings={!readingsNext} />
            <p className="prompt-meaning">{word.coreMeaning}</p>
          </>
        ) : (
          <p className="prompt-meaning" data-testid="writing-meanings">
            {item.entry.meanings.slice(0, 3).join(', ')}
          </p>
        )}
        {/* Stays as you drew it after Show answer, to compare. */}
        <DrawingPad count={toWrite} />
      </>
    ) : card.vector === 'meaning' ? (
      <span className="flash__kind">What does it mean?</span>
    ) : (
      <span className="flash__kind">{card.vector === 'on' ? 'Its on readings (音読み)' : 'Its kun readings (訓読み)'}</span>
    );

  const answer = answered && (
    <div className="flash__answer stack stack--tight" data-testid="kanji-review-answer">
      {card.vector === 'writing' && (
        <>
          <p className="kanji-question__kanji" lang="ja">
            {item.literal}
          </p>
          <StrokeOrder literal={item.literal} />
          <p className="muted small">Mark yourself on the shape and the stroke order together.</p>
        </>
      )}
      {card.vector === 'meaning' && (
        <>
          <p className="kanji-head__meanings">{item.entry.meanings.join(', ')}</p>
          {item.hook && <p className="muted small">{item.hook}</p>}
        </>
      )}
      {reading && typed && (
        <>
          {!gaveUp && (
            <p className={`result ${typed.right || typed.typo ? 'result--right' : 'result--wrong'}`} data-testid="typed-result">
              {typed.right ? 'Correct' : typed.typo ? 'Counted as correct' : `Not quite: you typed ${typed.answers.map((a) => `“${a.typed || '—'}”`).join(', ')}`}
            </p>
          )}
          <p className="kanji-review__readings" lang="ja" data-testid="asked-readings">
            {asked.map((r) => (
              <span key={r} className="kanji-review__reading">
                {r} <SpeakButton text={kunReading(r)} label={`Play ${kunReading(r)}`} />
              </span>
            ))}
          </p>
          {/* Folded: a kanji like 明 has ten kun readings, and the ones asked are what matters here. */}
          <details className="kanji-review__all">
            <summary className="small">All its readings and parts</summary>
            <KanjiFacts kanji={item.entry} partPages={[]} used={asked} linked={false} />
          </details>
        </>
      )}
      {item.words.length > 0 && card.vector !== 'writing' && (
        <ul className="plain-list small" aria-label="Your words with it" data-testid="kanji-review-words">
          {item.words.map((w) => (
            <li key={w.id}>
              <span lang="ja">{w.kanji}</span> {!readingsNext && <span className="muted" lang="ja">{w.kana}</span>} {w.coreMeaning}
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <>
      {question}
      {reading && !typed && (
        <ReadingBoxes
          literal={item.literal}
          kind={card.vector as 'on' | 'kun'}
          readings={asked}
          onCheck={(values) => setTyped({ ...checkReadings(values, asked, card.vector as 'on' | 'kun'), typo: false })}
        />
      )}
      {!answered && (
        <div className="grade-row grade-row--two">
          <button className="button button--again" onClick={dontKnow} title="Shortcut: 1">
            Don’t know
          </button>
          {!reading && (
            <button className="button button--primary" onClick={reveal} title="Shortcut: Space">
              Show answer
            </button>
          )}
        </div>
      )}
      {answer}
      {answered && (
        <div className="stack stack--tight kanji-review__grades">
          {retry ? (
            passed && !reading ? (
              <div className="grade-row grade-row--two" data-testid="retry-row">
                <button className="button button--again" onClick={() => grade(AGAIN)}>
                  Missed
                </button>
                <button className="button button--good" onClick={() => grade(GOOD)}>
                  Got it
                </button>
              </div>
            ) : (
              <button className={`button button--wide ${passed ? 'button--good' : 'button--again'}`} onClick={() => grade(passed ? GOOD : AGAIN)}>
                {passed ? 'Got it' : 'Continue'}
              </button>
            )
          ) : passed ? (
            <GradeButtons intervals={card.intervals} showIntervals={showIntervals} sending={sending} what={`the ${VECTOR_LABELS[card.vector].toLowerCase()}`} onGrade={grade} />
          ) : (
            <AgainButton intervals={card.intervals} showIntervals={showIntervals} sending={sending} onAgain={() => grade(AGAIN)} />
          )}
          {reading && typed && !passed && !gaveUp && (
            <button className="link-button" onClick={() => setTyped({ ...typed, typo: true })}>
              It was a typo — count it as correct
            </button>
          )}
          <SaveStatus sending={sending} error={saveError} />
        </div>
      )}
    </>
  );
}

/**
 * A box per reading asked, typed in kana (romaji turns into hiragana). A kun
 * reading's box sits between the kanji and its okurigana (明＿るい).
 */
function ReadingBoxes({ literal, kind, readings, onCheck }: { literal: string; kind: 'on' | 'kun'; readings: readonly string[]; onCheck: (values: string[]) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => {
    const inputs = refs.current.filter((el): el is HTMLInputElement => el !== null);
    for (const el of inputs) bind(el, { IMEMode: true });
    inputs[0]?.focus();
    return () => inputs.forEach((el) => unbind(el));
  }, []);
  return (
    <form
      className="stack stack--tight kanji-review__boxes"
      onSubmit={(e) => {
        e.preventDefault();
        onCheck(refs.current.map((el) => el?.value ?? ''));
      }}
    >
      {readings.map((r, i) => {
        const okurigana = kind === 'kun' ? kunParts(r).okurigana : '';
        return (
          <label key={r} className="kanji-review__box" lang="ja">
            {kind === 'kun' && <span aria-hidden="true">{literal}</span>}
            <input
              ref={(el) => {
                refs.current[i] = el;
              }}
              aria-label={`${kind === 'on' ? 'On' : 'Kun'} reading ${i + 1} of ${readings.length}${okurigana ? `, before ${okurigana}` : ''}`}
              placeholder={kind === 'on' ? 'on reading' : 'kun reading'}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
            />
            {okurigana && <span aria-hidden="true">{okurigana}</span>}
          </label>
        );
      })}
      <button type="submit" className="button button--primary button--wide">
        Check
      </button>
    </form>
  );
}
