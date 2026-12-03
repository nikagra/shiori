import { useState } from 'react';
import { checkReading } from '../../shared/kana';
import { promptParts, readingTraps, TRAP_LABELS, type PromptPart, type Question } from '../../shared/kanjiTest';
import { KanjiStrip } from './KanjiStrip';
import { KanaInput, SpeakButton } from './ui';

// One kanji test question (shared/kanjiTest.ts), as the N4 test asks it:
// read a word in kanji (typed and checked, naming the detail you missed),
// write it on paper from its reading, pick its spelling among look-alikes,
// or recall a kanji's meaning. After the answer, every kanji in the word
// with its meanings and readings, the asked ones set apart and the test
// ones with their lesson (Mikita, 3 Dec: a word's other kanji are often on
// the test too), without links: leaving would end the practice.

/** Where a test kanji is: its lesson, and whether it's for later. */
export type TestKanjiPlace = ReadonlyMap<string, { lesson: number; later: boolean }>;

export function KanjiQuestion({ question, test, onAnswer }: { question: Question; test: TestKanjiPlace; onAnswer: (right: boolean) => void }) {
  const [result, setResult] = useState<{ right: boolean; note?: string } | null>(null);
  const [shown, setShown] = useState(false);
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
  const notes = (extra: Record<string, string> = {}) => {
    const out: Record<string, string> = {};
    for (const [literal, place] of test) out[literal] = `Test L${place.lesson}${place.later ? ', later' : ''}`;
    return { ...out, ...extra };
  };
  const strip = (text: string, label = 'Kanji in the answer', extra?: Record<string, string>) => (
    <KanjiStrip text={text} word={question.kind === 'meaning' ? undefined : question.word} linked={false} label={label} notes={notes(extra)} marked={question.kanji} />
  );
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
  // Kanji in the word that aren't asked are given with their reading (過去 with only 去 asked).
  const parts = promptParts(word, question.kanji);

  if (question.kind === 'reading') {
    return (
      <article className="card flash stack" data-testid="kanji-question" data-kind="reading">
        <p className="muted small">How is it read?</p>
        {parts ? (
          <>
            <Mixed parts={parts} write={false} className="kanji-question__word" />
            <p className="muted small">The kanji with their reading above are given.</p>
          </>
        ) : (
          written
        )}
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
    return (
      <article className="card flash stack" data-testid="kanji-question" data-kind="writing">
        <p className="muted small">{parts ? 'Write the boxed part in kanji on paper; the rest is given.' : 'Write it in kanji on paper.'}</p>
        {parts ? (
          <>
            <Mixed parts={parts} write className="kanji-question__kana" />
            <p className="prompt-meaning">{word.coreMeaning}</p>
          </>
        ) : (
          kanaPrompt
        )}
        {shown ? (
          <>
            {written}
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
          {!result.right && picked && (
            strip(word.kanji + [...picked].filter((c) => !word.kanji.includes(c)).join(''), 'Kanji in the answer and your pick', Object.fromEntries([...picked].filter((c) => !word.kanji.includes(c)).map((c) => [c, 'Your pick'])))
          )}
          {result.right && kanjiAfter}
          {next}
        </>
      )}
    </article>
  );
}

/** A word with given kanji under their reading, and the asked ones as kanji (reading) or a box with their reading (writing). */
function Mixed({ parts, write, className }: { parts: PromptPart[]; write: boolean; className: string }) {
  return (
    <p className={className} lang="ja" data-testid="kanji-prompt">
      {parts.map((p, i) =>
        p.kind === 'given' ? (
          <ruby key={i}>
            {p.text}
            <rt>{p.reading}</rt>
          </ruby>
        ) : p.kind === 'asked' && write ? (
          <span key={i} className="kanji-blank" aria-label={`${p.reading}, to write`}>
            {p.reading}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  );
}
