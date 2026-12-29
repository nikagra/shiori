import { useState } from 'react';
import { SLOWER, TRAP_KINDS, type ListeningNotes } from '../../shared/listening';

// After a listening question (src/screens/ListeningSession.tsx): what decides
// the answer and why each other answer is a trap (step 2 of "Listening, JLPT
// style"), from the notes in the test's file.

/**
 * Whether a question's notes explain its answer: drafted for another one
 * (you put the answer right from the video), a trap would name it.
 */
export const notesFit = (notes: ListeningNotes, answer: number) => !notes.traps.some((t) => t.option === answer);

/** The sentence that decides it, with why, a way to hear just it again, and the traps. */
export function ListeningNotesView({ notes, playing, onHearKey }: { notes: ListeningNotes; playing: boolean; onHearKey: (start: number, end: number, rate: number) => void }) {
  const { key, traps } = notes;
  return (
    <div className="stack stack--tight" data-testid="listening-notes">
      <h3>What decides it</h3>
      <p className="listening-key" lang="ja" data-testid="listening-key">
        {key.text}
      </p>
      <p className="small">{key.why}</p>
      {key.start !== undefined && key.end !== undefined && (
        <div className="row">
          <button className="button" onClick={() => onHearKey(key.start!, key.end!, 1)} disabled={playing} data-testid="listening-hear-key">
            Hear it again
          </button>
          <button className="button" onClick={() => onHearKey(key.start!, key.end!, SLOWER)} disabled={playing} data-testid="listening-hear-key-slower">
            Slower
          </button>
        </div>
      )}
      {traps.length > 0 && (
        <>
          <h3>Why not the others</h3>
          <ul className="plain-list stack stack--tight" data-testid="listening-traps">
            {traps.map((t, i) => (
              <li key={i}>
                {t.option !== undefined && <strong>{t.option}. </strong>}
                <span className="muted">{TRAP_KINDS[t.kind]}:</span> <span lang="ja">{t.text}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** "The video shows another answer": puts right an answer the file got wrong. */
export function FixAnswer({ options, answer, sending, onFix }: { options: number; answer: number; sending: boolean; onFix: (n: number) => void }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <p className="small">
        <button className="link-button" onClick={() => setOpen(true)} data-testid="listening-fix-answer">
          The video shows another answer
        </button>
      </p>
    );
  return (
    <div className="listening-options" role="group" aria-label="The answer the video shows">
      {Array.from({ length: options }, (_, i) => i + 1)
        .filter((n) => n !== answer)
        .map((n) => (
          <button key={n} className="button" onClick={() => onFix(n)} disabled={sending} data-testid={`listening-fix-${n}`}>
            {n}
          </button>
        ))}
    </div>
  );
}
