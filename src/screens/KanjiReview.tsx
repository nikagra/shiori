import { useEffect, useRef, useState, type ReactNode } from 'react';
import { bind, unbind } from 'wanakana';
import { api } from '../api';
import { DrawingPad } from '../components/DrawingPad';
import { AGAIN, HARD } from '../components/Grades';
import { ReviewGrades, ReviewHeader, RetryBadge, RevealButtons, useReviewKeys, useReviewSession, useSaveGrade } from '../components/ReviewSession';
import { KanjiFacts } from '../components/KanjiFacts';
import { KanjiStrip } from '../components/KanjiStrip';
import { DailyNext, type ReviewKind } from '../components/dailyReview';
import { WritingPrompt } from '../components/KanjiQuestion';
import { StrokeOrder } from '../components/StrokeOrder';
import { ComesBack, KanaInput, Notice, plural, SpeakButton, TypeItOnce } from '../components/ui';
import { retryAt } from '../../shared/pageSession';
import { checkReading } from '../../shared/kana';
import { checkReadings, KANJI_PER_GO, kunParts, readingBoxes, VECTOR_LABELS, type KanjiReviewCard, type KanjiReviewItem, type ReadingAnswer } from '../../shared/kanjiReview';
import { writingPrompt } from '../../shared/kanjiTest';
import { kunReading } from '../../shared/kanjiEntry';

// Kanji review (#/kanji-review; shared/kanjiReview.ts): today's kanji, one
// at a time, each asking its sides that are due: writing it (from a word
// of yours in kana, the kanji boxed), or, with the kanji shown, its meaning
// and its on and kun readings. Writing and the others come on different
// days (oneKindToday; Mikita, 16 Dec), so neither gives the other away.
// Each side is graded on its own. A side missed comes back later in the
// session as practice (not graded), as word review does, and first you go
// over it once while it shows (Mikita, 24 Dec): type the word (or the reading asked alone) you missed,
// or trace the kanji you couldn't write. A missed meaning only comes back.

/** A kanji in this session; `retry`: its sides missed earlier, asked again as practice. */
type SessionKanji = KanjiReviewItem & { retry?: number };

const KANJI_UNIT: [string, string] = ['other kanji', 'other kanji'];

/** then: part of Today's daily review (#/kanji-review?then=pairs), so those due come next. */
export function KanjiReview({ then = [] }: { then?: ReviewKind[] }) {
  const { items, item, index, length, position, total, left, graded, error, setError, showIntervals, load, next } = useReviewSession<SessionKanji>(api.kanjiReview);

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!items) return <p className="muted">Loading…</p>;

  if (!item) {
    return (
      <div className="stack">
        <h1>Kanji review</h1>
        <Notice kind="success">
          <p data-testid="kanji-review-done">{graded > 0 ? `Done: ${plural(graded, 'kanji', 'kanji')} reviewed.` : 'No kanji to review right now.'}</p>
        </Notice>
        {left > 0 ? (
          <>
            <button className="button button--primary" onClick={load}>
              Continue with the next {Math.min(KANJI_PER_GO, left)}
            </button>
            <a className="button" href="#/">
              Back to Today
            </a>
          </>
        ) : (
          <>
            <p className="muted small">Kanji start review the day after their batch is introduced, or after “I know these” on a lesson.</p>
            <DailyNext then={then} />
          </>
        )}
      </div>
    );
  }

  return (
    <KanjiReviewCardView
      key={`${item.literal}:${item.retry ?? 0}`}
      item={item}
      position={position}
      total={total}
      comesBackAfter={retryAt(index, length) - index - 1}
      showIntervals={showIntervals}
      onError={setError}
      onDone={(missed) => next(missed.length ? { ...item, cards: missed } : undefined)}
    />
  );
}

/** One kanji: its due sides one after another. */
function KanjiReviewCardView({
  item,
  position,
  total,
  comesBackAfter,
  showIntervals,
  onDone,
  onError,
}: {
  item: SessionKanji;
  position: number;
  total: number;
  /** Other kanji before a missed side comes back. */
  comesBackAfter: number;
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
      <ReviewHeader title="Kanji review" position={position} total={total} />
      <Side
        key={card.cardId}
        item={item}
        card={card}
        retry={retry}
        comesBackAfter={comesBackAfter}
        showIntervals={showIntervals}
        onRevealed={() => setWritten(true)}
        onError={onError}
        onNext={next}
      >
        {retry && <RetryBadge />}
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
      </Side>
    </div>
  );
}

/**
 * One side of a kanji: the card with the question and the answer (below
 * `children`, what the card shows of the whole kanji), then the answer box
 * and the grades under it, as in word review.
 */
function Side({
  children,
  item,
  card,
  retry,
  comesBackAfter,
  showIntervals,
  onRevealed,
  onError,
  onNext,
}: {
  item: SessionKanji;
  card: KanjiReviewCard;
  retry: boolean;
  comesBackAfter: number;
  showIntervals: boolean;
  /** Writing's answer is showing: the kanji can show. */
  onRevealed: () => void;
  onError: (message: string) => void;
  /** Graded (or practised); `again`: missed, so it comes back today. */
  onNext: (again: boolean) => void;
  children: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const [typed, setTyped] = useState<{ answers: ReadingAnswer[]; right: boolean; typo: boolean } | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  // After Again: go over the side once while it shows, then it comes back.
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [traced, setTraced] = useState(false);
  // Each try at a reading's boxes starts them afresh.
  const [copyTries, setCopyTries] = useState(0);
  // A reading you can't get from the kanji alone: its word's meaning as a hint, capping the grade at Hard (Mikita, 24 Dec), as a word's page hint does.
  const [hinted, setHinted] = useState(false);
  const { sending, saveError, save } = useSaveGrade(onError);
  const started = useRef(Date.now());
  // A writing question gives one of your words in kana, a different one each time when there are several.
  const [word] = useState(() => item.words[Math.floor(Math.random() * item.words.length)]);
  const prompt = word ? writingPrompt(word, [item.literal]) : null;
  // Its readings are still to come: the words listed with an answer leave out their kana (村長 without そんちょう), so they don't give the answer away.
  const readingsNext = item.cards.slice(item.cards.findIndex((c) => c.cardId === card.cardId) + 1).some((c) => c.vector === 'on' || c.vector === 'kun');
  // A kanji with no reading of its own in the word (明日: あした) is boxed with its neighbour: a square each.
  const toWrite = prompt ? Math.max(1, prompt.filter((p) => p.blank).reduce((n, p) => n + [...p.text].length, 0)) : 1;
  const reading = card.vector === 'on' || card.vector === 'kun';
  // A reading is asked inside one of your words that reads the kanji so (Mikita, 21 Dec); on its own only when none does.
  const inWord = reading ? card.word : null;
  const asked = card.readings;
  // What a reading's boxes take: the stem of a kun reading (あか of あか.るい), an on reading whole.
  const copyBoxes = reading ? readingBoxes(asked, card.vector as 'on' | 'kun').map((b) => (card.vector === 'on' ? b.readings[0] : kunParts(b.readings[0]).stem)) : [];
  const answered = reading ? typed !== null : shown;
  // Your words with it, under the answer; the word just read is shown above them already.
  const others = inWord ? item.words.filter((w) => w.id !== inWord.id) : item.words;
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

  // A missed meaning has nothing to type: it only comes back.
  const missed = (again: boolean) => (again && card.vector !== 'meaning' ? setCopying(true) : onNext(again));

  const grade = async (rating: number) => {
    if (sending || copying) return;
    if (retry) return missed(rating === AGAIN);
    if (hinted && rating > HARD) return;
    const sent = await save(() =>
      api.submitKanjiReview(card.cardId, {
        rating,
        hintUsed: hinted,
        answer: typed && !gaveUp ? typed.answers.map((a) => a.typed).join(' ') : undefined,
        correct: typed && !gaveUp ? typed.right || typed.typo : undefined,
        durationMs: Date.now() - started.current,
        due: card.due,
      }),
    );
    if (sent.ok) missed(rating === AGAIN);
  };

  useReviewKeys({ answered, passed, retry, revealable: !reading, onReveal: reveal, onDontKnow: dontKnow, onGrade: grade }, !copying);

  const question =
    card.vector === 'writing' ? (
      <>
        <span className="flash__kind">Write the kanji</span>
        {prompt ? (
          <>
            <WritingPrompt prompt={prompt} />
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
    ) : inWord ? (
      <>
        <span className="flash__kind">Read the word</span>
        <p className="kanji-review__word" lang="ja" data-testid="reading-word">
          <MarkedKanji text={inWord.kanji} literal={item.literal} />
        </p>
        {hinted && !answered && (
          <p className="prompt-meaning" data-testid="reading-hint">
            {inWord.coreMeaning}
          </p>
        )}
      </>
    ) : (
      <>
        <span className="flash__kind">{card.vector === 'on' ? 'Its on reading (音読み)' : 'Its kun reading (訓読み)'}</span>
        {hinted && !answered && (
          <p className="prompt-meaning" data-testid="reading-hint">
            {item.entry.meanings.slice(0, 3).join(', ')}
          </p>
        )}
      </>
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
          {inWord && (
            <div data-testid="reading-word-answer">
              <p lang="ja" className="kanji-review__word-answer">
                {inWord.kanji} <span className="muted">{inWord.kana}</span> <SpeakButton text={inWord.kana} label={`Play ${inWord.kana}`} />
              </p>
              <p>{inWord.coreMeaning}</p>
              {/* Every kanji in the word, the one asked set apart: the others may be ones you don't know yet (過 in 過去; Mikita, 24 Dec). */}
              <KanjiStrip text={inWord.kanji} reading={inWord} linked={false} label="Kanji in the word" marked={[item.literal]} noReadings={readingsNext ? [item.literal] : []} />
            </div>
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
            <KanjiFacts kanji={item.entry} partPages={[]} used={asked} />
          </details>
        </>
      )}
      {others.length > 0 && card.vector !== 'writing' && (
        <ul className="plain-list small" aria-label="Your words with it" data-testid="kanji-review-words">
          {others.map((w) => (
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
      <article className="card flash stack" data-testid="kanji-review-card" data-vector={card.vector}>
        {children}
        {question}
        {answer}
      </article>
      {inWord && !typed && (
        <KanaInput
          label={`Reading of ${inWord.kanji}`}
          onSubmit={(value) => {
            // The word's whole reading, typed: the kanji itself doesn't count.
            const check = checkReading(value, { kana: inWord.kana, kanji: null });
            setTyped({ answers: [{ typed: check.normalized, reading: null }], right: check.correct, typo: false });
          }}
        />
      )}
      {reading && !inWord && !typed && (
        <ReadingBoxes
          literal={item.literal}
          kind={card.vector as 'on' | 'kun'}
          readings={asked}
          onCheck={(values) => setTyped({ ...checkReadings(values, asked, card.vector as 'on' | 'kun'), typo: false })}
        />
      )}
      {reading && !answered && !hinted && (
        <button className="link-button" onClick={() => setHinted(true)}>
          {inWord ? 'What does the word mean?' : 'What does it mean?'}{retry ? '' : ' (caps the grade at Hard)'}
        </button>
      )}
      {!answered && <RevealButtons onDontKnow={dontKnow} onReveal={reading ? undefined : reveal} />}
      {copying &&
        (reading ? (
          // A reading in a word is typed as the word, in kana; one asked alone, into its boxes again, as the boxes take it (あか before るい).
          <TypeItOnce
            word={{ kana: inWord ? inWord.kana : copyBoxes.join('、'), kanji: null }}
            back={comesBackAfter}
            unit={KANJI_UNIT}
            inputKey="copy"
            copied={copied}
            onMiss={setCopied}
            onDone={() => onNext(true)}
          >
            {inWord ? undefined : (
              <ReadingBoxes
                key={copyTries}
                literal={item.literal}
                kind={card.vector as 'on' | 'kun'}
                readings={asked}
                onCheck={(values) => (checkReadings(values, asked, card.vector as 'on' | 'kun').right ? onNext(true) : (setCopied(values.filter(Boolean).join('、')), setCopyTries((n) => n + 1)))}
              />
            )}
          </TypeItOnce>
        ) : (
          <section className="stack stack--tight" aria-label="Trace it once">
            <p className="small" data-testid="encode-prompt">
              Trace <span lang="ja">{item.literal}</span> once over the faint copy, in stroke order. <ComesBack back={comesBackAfter} unit={KANJI_UNIT} />
            </p>
            <DrawingPad count={1} ghost={[item.literal]} onDrawn={setTraced} />
            <button className="button button--primary button--wide" disabled={!traced} onClick={() => onNext(true)}>
              Done
            </button>
          </section>
        ))}
      {answered && !copying && (
        <ReviewGrades
          retry={retry}
          passed={passed}
          revealable={!reading}
          intervals={card.intervals}
          showIntervals={showIntervals}
          sending={sending}
          saveError={saveError}
          capped={hinted && !retry}
          what={`the ${VECTOR_LABELS[card.vector].toLowerCase()}${card.reading ? ` ${card.reading}` : ''}`}
          onGrade={grade}
          onTypo={reading && typed && !passed && !gaveUp ? () => setTyped({ ...typed, typo: true }) : undefined}
        />
      )}
    </>
  );
}

/** A word with the kanji being reviewed marked in it (明 in 説明). */
function MarkedKanji({ text, literal }: { text: string; literal: string }) {
  return (
    <>
      {[...text].map((c, i) =>
        c === literal ? (
          <mark key={i} className="kanji-review__mark">
            {c}
          </mark>
        ) : (
          c
        ),
      )}
    </>
  );
}

/**
 * A box per reading asked (readingBoxes: a kun reading's stem once, ほそ for
 * ほそ.い and ほそ.る), typed in kana (romaji turns into hiragana). A kun box
 * sits between the kanji and its ending when it has one (明＿るい).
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
      {readingBoxes(readings, kind).map((box, i, boxes) => {
        const { okurigana } = box;
        return (
          <label key={box.readings[0]} className="kanji-review__box" lang="ja">
            {kind === 'kun' && <span aria-hidden="true">{literal}</span>}
            <input
              ref={(el) => {
                refs.current[i] = el;
              }}
              aria-label={`${kind === 'on' ? 'On' : 'Kun'} reading ${i + 1} of ${boxes.length}${okurigana ? `, before ${okurigana}` : ''}`}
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
