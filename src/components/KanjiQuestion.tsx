import { useState } from 'react';
import { checkReading } from '../../shared/kana';
import { kanjiToWrite, readingTraps, TRAP_LABELS, writingPrompt, type PromptPart, type Question } from '../../shared/kanjiTest';
import { KanjiStrip } from './KanjiStrip';
import { StrokeOrderDetails } from './StrokeOrder';
import { DrawingPad } from './DrawingPad';
import { kanjiCharacters } from '../../shared/furigana';
import { KanaInput, SpeakButton } from './ui';
import { useFurigana } from '../furigana';

// One kanji test question (shared/kanjiTest.ts), as the N4 test asks it:
// read a word in kanji (typed and checked, naming the detail you missed),
// write it on paper from its reading, pick its spelling among look-alikes,
// or recall a kanji's meaning. After the answer, every kanji in the word
// with its meanings and readings, the asked ones set apart and the test
// ones with their lesson (Mikita, 3 Dec: a word's other kanji are often on
// the test too), without links: leaving would end the practice.

/** Where a test kanji is, as its note after an answer says it ("Test L2"), and whether it's for later. */
export type TestKanjiPlace = ReadonlyMap<string, { note: string; later: boolean }>;

export function KanjiQuestion({ question, test, onAnswer }: { question: Question; test: TestKanjiPlace; onAnswer: (right: boolean) => void }) {
  const [result, setResult] = useState<{ right: boolean; note?: string } | null>(null);
  const [shown, setShown] = useState(false);
  const { known } = useFurigana();
  const answer = (right: boolean, note?: string) => setResult({ right, note });

  const next = result && (
    <button type="button" className={`button button--wide ${result.right ? 'button--good' : 'button--again'}`} onClick={() => onAnswer(result.right)} autoFocus>
      Next
    </button>
  );
  const selfCheck = (
    <div className="grade-row grade-row--two">
      <button type="button" className="button button--again" onClick={() => onAnswer(false)}>
        Missed
      </button>
      <button type="button" className="button button--good" onClick={() => onAnswer(true)}>
        Knew it
      </button>
    </div>
  );
  const showAnswer = (
    <button type="button" className="button button--primary button--wide" onClick={() => setShown(true)}>
      Show answer
    </button>
  );
  // Every kanji in the word, not only the ones asked about (set apart): the others are anchors, and often on the test too.
  const strip = (text: string, label = 'Kanji in the answer', extra: Record<string, string> = {}) => {
    const notes: Record<string, string> = {};
    for (const [literal, place] of test) notes[literal] = `${place.note}${place.later ? ', later' : ''}`;
    return <KanjiStrip text={text} reading={question.kind === 'meaning' ? undefined : question.word} linked={false} label={label} notes={{ ...notes, ...extra }} marked={question.kanji} />;
  };
  const kanjiAfter = (result || shown) && strip(question.kind === 'meaning' ? question.kanji.join('') : question.word.kanji);

  if (question.kind === 'meaning') {
    return (
      <article className="card flash stack" data-testid="kanji-question" data-kind="meaning">
        <p className="muted small">What does it mean?</p>
        <p className="kanji-question__kanji" lang="ja">
          {question.kanji[0]}
        </p>
        {shown ? selfCheck : showAnswer}
        {kanjiAfter}
      </article>
    );
  }

  const { word } = question;
  const kanaPrompt = (
    <>
      <p className="kanji-question__kana" lang="ja">
        {word.kana}
      </p>
      <p className="prompt-meaning">{word.coreMeaning}</p>
    </>
  );
  const written = (
    <p className="kanji-question__word" lang="ja">
      {word.kanji}
    </p>
  );

  if (question.kind === 'reading') {
    return (
      <article className="card flash stack" data-testid="kanji-question" data-kind="reading">
        <p className="muted small">How is it read?</p>
        {written}
        <p className="muted">{word.coreMeaning}</p>
        {!result ? (
          <KanaInput
            onSubmit={(value) => {
              const { correct, normalized } = checkReading(value, { kana: word.kana, kanji: null });
              if (correct) return answer(true);
              const traps = readingTraps(word.kana, normalized);
              answer(false, `You typed “${normalized || '—'}”.${traps.length ? ` Look at ${traps.map((t) => TRAP_LABELS[t]).join(', and ')}.` : ''}`);
            }}
          />
        ) : (
          <>
            <p className={`result ${result.right ? 'result--right' : 'result--wrong'}`} data-testid="kanji-result">
              {result.right ? 'Correct' : result.note}
            </p>
            <p className="kanji-question__kana" lang="ja">
              {word.kana} <SpeakButton text={word.kana} />
            </p>
            {!result.right && (
              <button type="button" className="link-button" onClick={() => answer(true)}>
                It was a typo — count it as correct
              </button>
            )}
            {next}
          </>
        )}
        {kanjiAfter}
      </article>
    );
  }

  if (question.kind !== 'lookalike') {
    // The kanji to write are boxes under their reading; the word's other kanji are written out, so you know which to write.
    // Every kanji you should know is boxed, not only the ones asked about.
    const prompt = writingPrompt(word, kanjiToWrite(word.kanji, question.kanji, test, known));
    const toWrite = prompt.filter((p) => p.blank).flatMap((p) => [...p.text]);
    return (
      <article className="card flash stack" data-testid="kanji-question" data-kind="writing">
        <p className="muted small">Write the boxed kanji, below or on paper.</p>
        <WritingPrompt prompt={prompt} />
        <p className="prompt-meaning">{word.coreMeaning}</p>
        {/* Stays as you drew it after Show answer, to compare. */}
        <DrawingPad count={toWrite.length} />
        {shown ? (
          <>
            {written}
            <StrokeOrderDetails literals={kanjiCharacters(toWrite.join(''))} size="small" />
            {selfCheck}
          </>
        ) : (
          showAnswer
        )}
        {kanjiAfter}
      </article>
    );
  }

  // Look-alikes: one spelling is the word, the others swap a kanji for one drawn with the same parts.
  const picked = result?.note;
  // The look-alike kanji in a wrong pick (the rest of the spelling is the word's).
  const pickedOnly = picked ? [...picked].filter((c) => !word.kanji.includes(c)) : [];
  return (
    <article className="card flash stack" data-testid="kanji-question" data-kind="lookalike">
      <p className="muted small">Which is the right kanji?</p>
      {kanaPrompt}
      <div className="kanji-choices" role="group" aria-label="Spellings">
        {question.choices.map((c) => (
          <button
            key={c}
            type="button"
            lang="ja"
            className={`kanji-choice${result && c === word.kanji ? ' is-right' : ''}${result && c === picked && !result.right ? ' is-wrong' : ''}`}
            disabled={result !== null}
            onClick={() => answer(c === word.kanji, c)}
          >
            {c}
          </button>
        ))}
      </div>
      {result && (
        <>
          <p className={`result ${result.right ? 'result--right' : 'result--wrong'}`} data-testid="kanji-result">
            {result.right ? 'Correct' : `It’s ${word.kanji}`}
          </p>
          {!result.right && strip(word.kanji + pickedOnly.join(''), 'Kanji in the answer and your pick', Object.fromEntries(pickedOnly.map((c) => [c, 'Your pick'])))}
          {result.right && kanjiAfter}
          {next}
        </>
      )}
    </article>
  );
}

/** A word in kana with the kanji to write as boxes under their reading (writingPrompt); its other kanji are written out. */
/**
 * A word to write, the kanji to write as boxes. `readings: false` leaves the
 * readings out (□長 rather than そんちょう over the boxes): kanji review, when
 * the same kanji's readings are asked next.
 */
export function WritingPrompt({ prompt, readings = true }: { prompt: readonly PromptPart[]; readings?: boolean }) {
  return (
    <p
      className="kanji-question__prompt"
      lang="ja"
      data-testid="writing-prompt"
      aria-label={prompt.map((p) => (p.blank ? (readings ? `[${p.reading}]` : '[ ]') : p.text)).join('')}
    >
      {prompt.map((p, i) =>
        p.reading === undefined || !readings ? (
          p.blank ? (
            <span key={i}>
              {[...p.text].map((_, j) => (
                <span key={j} className="kanji-blank" />
              ))}
            </span>
          ) : (
            <span key={i}>{p.text}</span>
          )
        ) : p.reading === undefined ? (
          <span key={i}>{p.text}</span>
        ) : (
          <ruby key={i}>
            {p.blank ? [...p.text].map((_, j) => <span key={j} className="kanji-blank" />) : p.text}
            <rt>{p.reading}</rt>
          </ruby>
        ),
      )}
    </p>
  );
}
