import { useEffect, useRef, useState } from 'react';
import { api, shortPos, type PageDetail, type QueueItem } from '../api';
import { PageGrid } from '../components/PageGrid';
import { HookEditor } from '../components/HookEditor';
import { KanjiStrip } from '../components/KanjiStrip';
import { LeechLinks } from '../components/Leeches';
import { AGAIN, HARD } from '../components/Grades';
import { ReviewGrades, ReviewHeader, RetryBadge, RevealButtons, useReviewKeys, useReviewSession, useSaveGrade } from '../components/ReviewSession';
import { Hook, JapaneseWord, KanaInput, Meaning, Notice, plural, SpeakButton, TypeItOnce } from '../components/ui';
import { useKanjiReviewCount } from '../components/kanjiReviewCount';
import { checkReading } from '../../shared/kana';
import { retryAt } from '../../shared/pageSession';
import { useSettings } from '../settings';
import { speak } from '../speech';


/**
 * A card in this session. `retry`: a card graded Again earlier today, asked
 * again until it's right once. Retries are practice: nothing is sent.
 */
type SessionItem = QueueItem & { retry?: number };


/** thenKanji: part of Today's daily review (#/review?then=kanji), so the kanji due come next. */
export function Review({ thenKanji = false }: { thenKanji?: boolean }) {
  const session = useReviewSession<SessionItem>(api.reviewQueue);
  const { items, item, index, length, position, total, left, graded, error, setError, showIntervals, load, next } = session;
  /** Words that became leeches this session: they've left review. */
  const [leeches, setLeeches] = useState<QueueItem['word'][]>([]);
  /** Words on a page missed this session, for "Practise today's misses" at the end (it drills words on their pages, leeches left out). */
  const [missed, setMissed] = useState<Set<number>>(new Set());
  const toPractise = [...missed].filter((id) => !leeches.some((w) => w.id === id)).length;

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!items) return <p className="muted">Loading…</p>;

  const leechNotice = leeches.length > 0 && (
    <Notice>
      <p data-testid="leech-notice">
        <LeechLinks words={leeches} />{' '}
        {leeches.length === 1 ? 'keeps slipping, so it leaves' : 'keep slipping, so they leave'} review for now. Tap to give{' '}
        {leeches.length === 1 ? 'it' : 'them'} a new approach: a fresh page, a memory hook or a clearer meaning.
      </p>
    </Notice>
  );
  if (!item) {
    const more = left > 0;
    return (
      <div className="stack">
        <h1>Review</h1>
        {leechNotice}
        <Notice kind="success">
          <p data-testid="review-done">{graded > 0 ? `Done: ${graded} reviewed.` : 'Nothing to review right now.'}</p>
        </Notice>
        {more ? (
          <button className="button button--primary" onClick={load}>
            Continue with the next {Math.min(50, left)}
          </button>
        ) : thenKanji ? (
          <KanjiNext />
        ) : (
          <a className="button" href="#/">
            Back to Today
          </a>
        )}
        {/* Only once review is done: practice belongs after it. */}
        {toPractise > 0 && !more && (
          <>
            <p className="muted small">Missed words stick better with another go while they are fresh. It isn't counted: their schedule stays as it is.</p>
            <a className="button" href="#/practise/missed">
              Practise today’s misses
            </a>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="stack">
      {leechNotice}
      <ReviewCard
        key={`${item.cardId}:${item.retry ?? 0}`}
        item={item}
        position={position}
        total={total}
        comesBackAfter={retryAt(index, length) - index - 1}
        showIntervals={showIntervals}
        onError={setError}
        onGraded={(leech, again, word) => {
          if (leech) setLeeches((all) => [...all, item.word]);
          // Missed: back in this session after a few other cards (Mikita, 30 Oct:
          // a word missed today and only seen again tomorrow is missed again).
          // With the word as it is now: a meaning edited on the card stays edited.
          if (again && item.page) setMissed((m) => new Set(m).add(item.word.id));
          next(again ? { ...item, word } : undefined);
        }}
      />
    </div>
  );
}

/** After the words of the daily review: on to the kanji due, if any. */
function KanjiNext() {
  const kanji = useKanjiReviewCount();
  // Not "Back to Today" before the count is in: that would leave the daily review with kanji still due.
  if (kanji === undefined) return <p className="muted small">Loading…</p>;
  return kanji && kanji.due > 0 ? (
    <a className="button button--primary" href="#/kanji-review" data-testid="review-then-kanji">
      Continue with {plural(kanji.due, 'kanji', 'kanji')}
    </a>
  ) : (
    <a className="button" href="#/">
      Back to Today
    </a>
  );
}

function ReviewCard({
  item,
  position,
  total,
  comesBackAfter,
  showIntervals,
  onGraded,
  onError,
}: {
  item: SessionItem;
  position: number;
  total: number;
  /** Other cards before a missed card comes back. */
  comesBackAfter: number;
  /** A line under the grade buttons with when each grade brings the word back. */
  showIntervals: boolean;
  /** leech: this answer made the word a leech, so it leaves review. again: missed, so it comes back today. */
  onGraded: (leech: boolean, again: boolean, word: QueueItem['word']) => void;
  onError: (message: string) => void;
}) {
  const retry = Boolean(item.retry);
  // After a miss: type the word once while looking at it, then it comes back.
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [writingHook, setWritingHook] = useState(false);
  // A hook written but not saved yet is saved when the typing is done, so it isn't lost.
  const hookDraft = useRef<string | null>(null);
  const finishCopying = async () => {
    const draft = hookDraft.current?.trim();
    if (draft === undefined || draft === (word.hook ?? '')) return onGraded(false, true, word);
    try {
      const saved = await api.updateWord(word.id, { hook: draft || null });
      onGraded(false, true, { ...word, hook: saved.hook });
    } catch (e) {
      setSaveError(`the memory hook wasn't saved (${(e as Error).message})`);
    }
  };
  const [settings] = useSettings();
  const [word, setWord] = useState(item.word);
  const [revealed, setRevealed] = useState(false);
  const [typed, setTyped] = useState<{ value: string; correct: boolean; typo: boolean } | null>(null);
  // "Don't know": straight to the answer; the only grade left is Again.
  const [gaveUp, setGaveUp] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  // Kanji a furigana peek moved to "still learning". The peek doesn't cap the
  // grade: this card tests meaning, the peek counts against the kanji instead.
  const [moved, setMoved] = useState('');
  const [hintPage, setHintPage] = useState<PageDetail | null>(null);
  const { sending, saveError, setSaveError, save } = useSaveGrade(onError);
  const started = useRef(Date.now());
  const reading = item.direction === 'jp_en';
  const listening = reading && settings.listenFirst;

  useEffect(() => {
    if (listening) speak(word.kana);
    // Only when the card first appears.
  }, []);

  const reveal = () => {
    if (revealed) return;
    setRevealed(true);
    if (settings.autoPlay) speak(word.kana);
  };

  const showHint = async () => {
    if (!item.page) return;
    setHintUsed(true);
    try {
      setHintPage(await api.page(item.page.id));
    } catch (e) {
      onError((e as Error).message);
    }
  };

  const grade = async (rating: number) => {
    if (sending || copying) return;
    // A retry is practice: only whether it's right now matters.
    if (retry) return rating === AGAIN ? setCopying(true) : onGraded(false, false, word);
    if (hintUsed && rating > HARD) return;
    const sent = await save(() =>
      api.submitReview(item.cardId, {
        rating,
        hintUsed,
        // A give-up on a typing card is logged with no answer, unlike an empty one.
        answer: gaveUp ? undefined : typed?.value,
        correct: typed ? typed.correct || typed.typo : undefined,
        durationMs: Date.now() - started.current,
        due: item.due,
      }),
    );
    if (!sent.ok) return;
    // A leech leaves review: another look the same way isn't what it needs.
    if (rating === AGAIN && !sent.result.leech) setCopying(true);
    else onGraded(sent.result.leech, false, word);
  };

  const dontKnow = () => {
    if (reading) {
      if (revealed) return;
      setGaveUp(true);
      reveal();
    } else if (!typed) {
      setGaveUp(true);
      setTyped({ value: '', correct: false, typo: false });
      if (settings.autoPlay) speak(word.kana);
    }
  };

  const answered = reading ? revealed : typed !== null;
  const passed = !gaveUp && (reading || (typed !== null && (typed.correct || typed.typo)));

  useReviewKeys({ answered, passed, retry, revealable: reading, onReveal: reveal, onDontKnow: dontKnow, onGrade: grade }, !copying);

  return (
    <div className="stack">
      <ReviewHeader title="Review" position={position} total={total} />

      <article className="card flash" data-testid="review-card" data-direction={item.direction}>
        {retry && <RetryBadge />}
        <span className="flash__kind">{reading ? 'What does it mean?' : 'How do you say it?'}</span>
        {reading ? (
          <>
            {listening && !revealed ? (
              <div className="listen">
                <SpeakButton text={word.kana} label="Play again" />
                <span className="muted">Listen, then recall the meaning</span>
              </div>
            ) : (
              <JapaneseWord word={word} showReading={revealed} onHint={setMoved} />
            )}
            {moved && (
              <p className="muted small" data-testid="moved-to-learning">
                <span lang="ja">{moved}</span> moved to Still learning: furigana will show over it until you take it off that list in Settings.
              </p>
            )}
            {revealed && (
              <div className="flash__answer">
                <SpeakButton text={word.kana} />
                <Meaning
                  word={word}
                  onEdit={async (m) => {
                    setWord(await api.updateWord(word.id, { coreMeaning: m }));
                  }}
                />
                {/* No links: a tap would leave the review. */}
                <KanjiStrip text={word.kanji} reading={word} linked={false} />
              </div>
            )}
          </>
        ) : (
          <>
            <p className="prompt-meaning">{word.coreMeaning}</p>
            {word.pos && <p className="meaning__pos">{shortPos(word.pos)}</p>}
            {typed && (
              <div className="flash__answer">
                <p className={typed.correct || typed.typo ? 'result result--right' : 'result result--wrong'} data-testid="typed-result">
                  {typed.correct ? 'Correct' : typed.typo ? 'Counted as correct' : gaveUp ? 'Here it is' : `Not quite: you typed “${typed.value || '—'}”`}
                </p>
                <JapaneseWord word={word} showReading size="small" />
                <SpeakButton text={word.kana} />
                <Hook word={word} />
                <KanjiStrip text={word.kanji} reading={word} linked={false} />
              </div>
            )}
          </>
        )}
      </article>

      {hintPage && item.page && (
        <section className="stack stack--tight" aria-label="Page hint">
          <p className="muted small">
            From page {item.page.number}, position {item.page.position + 1}. Using the hint caps this review at Hard.
          </p>
          <PageGrid page={hintPage} mode="written" highlight={item.page.position} hideHighlighted />
        </section>
      )}

      {reading && !revealed && <RevealButtons onDontKnow={dontKnow} onReveal={reveal} />}
      {reading && !revealed && !retry && (
        <p className="muted small grade-hint" data-testid="dont-know-hint">
          Don’t know counts as Again. Show answer lets you grade yourself.
        </p>
      )}
      {!reading && !typed && (
        <div className="stack stack--tight">
          <KanaInput
            onSubmit={(value) => {
              const r = checkReading(value, word);
              setTyped({ value, correct: r.correct, typo: false });
              if (settings.autoPlay) speak(word.kana);
            }}
          />
          <RevealButtons onDontKnow={dontKnow} />
        </div>
      )}

      {answered && !copying && (
        <ReviewGrades
          retry={retry}
          passed={passed}
          revealable={reading}
          intervals={item.intervals}
          showIntervals={showIntervals}
          sending={sending}
          saveError={saveError}
          capped={hintUsed}
          onGrade={grade}
          onTypo={!passed && !reading && !gaveUp ? () => setTyped({ ...typed!, typo: true }) : undefined}
        />
      )}

      {copying && (
        <>
          <TypeItOnce
            word={word}
            back={comesBackAfter}
            inputKey="copy"
            copied={copied}
            onMiss={setCopied}
            onDone={finishCopying}
          />
          {saveError && <Notice kind="error">{saveError}</Notice>}
          {/* A missed word may need a new way in: a story it sounds like, or its parts. */}
          {writingHook ? (
            <section className="card stack stack--tight" aria-label="Memory hook">
              <HookEditor
                word={word}
                partsLinked={false}
                onDraft={(text) => (hookDraft.current = text)}
                onSaved={(saved) => {
                  hookDraft.current = null;
                  setWord({ ...word, hook: saved.hook });
                }}
              />
            </section>
          ) : (
            <button className="link-button" onClick={() => setWritingHook(true)}>
              {word.hook ? 'Change its memory hook' : 'Write a memory hook'}
            </button>
          )}
        </>
      )}

      {item.page && !hintPage && !answered && !retry && (
        <button className="link-button" onClick={showHint}>
          Where did I learn this? (caps the grade at Hard)
        </button>
      )}
    </div>
  );
}
