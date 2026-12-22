import { Fragment, useEffect, useRef } from 'react';
import { bind, unbind } from 'wanakana';
import { BLANK, KIND_INFO, PAIR_SIDES, sentencesOf, written, type Pair, type PairSide } from '../../shared/pairs';
import type { PairTyped } from '../../shared/pairReview';
import { RubyText, SpeakButton } from './ui';

// A pair asked and answered as one item, in its order (pairs, phase 2): the
// boxes you type it in, its meanings as a prompt, and the pair as an answer.
// Used by a group's check (PairGroup.tsx) and by pair review.

/**
 * A box per side, in the pair's order (jidoushi, then tadoushi), typed in
 * kana (romaji turns into hiragana) or the spelling. `label`: what the
 * button says.
 */
export function PairBoxes({ pair, label = 'Check', onCheck }: { pair: Pick<Pair, 'kind'>; label?: string; onCheck: (typed: Record<PairSide, string>) => void }) {
  const refs = useRef<Record<PairSide, HTMLInputElement | null>>({ first: null, second: null });
  useEffect(() => {
    const inputs = PAIR_SIDES.map((s) => refs.current[s]).filter((el): el is HTMLInputElement => el !== null);
    for (const el of inputs) bind(el, { IMEMode: true });
    inputs[0]?.focus();
    return () => inputs.forEach((el) => unbind(el));
  }, []);
  const names = KIND_INFO[pair.kind];
  return (
    <form
      className="stack stack--tight pair-boxes"
      onSubmit={(e) => {
        e.preventDefault();
        onCheck({ first: refs.current.first?.value ?? '', second: refs.current.second?.value ?? '' });
      }}
    >
      <div className="pair-boxes__row" lang="ja">
        {PAIR_SIDES.map((side) => (
          <label key={side} className="pair-boxes__box">
            <span className="small muted">{names[side]}</span>
            <input
              ref={(el) => {
                refs.current[side] = el;
              }}
              aria-label={names[side]}
              placeholder="kana or romaji"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              // Enter in the first box goes on to the second.
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing && side === 'first') {
                  e.preventDefault();
                  refs.current.second?.focus();
                }
              }}
            />
          </label>
        ))}
      </div>
      <button type="submit" className="button button--primary button--wide">
        {label}
      </button>
    </form>
  );
}

/** The pair's meanings in its order, each under its side's name: what the pair is typed from. */
export function PairMeanings({ pair }: { pair: Pick<Pair, 'kind' | 'first' | 'second'> }) {
  const names = KIND_INFO[pair.kind];
  return (
    <dl className="pair-meanings" data-testid="pair-meanings">
      {PAIR_SIDES.map((side) => (
        <div key={side}>
          <dt className="small muted">{names[side]}</dt>
          <dd>{pair[side].meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The pair in its order with its kana, and a play button; with `typed` wrong, what you typed under it, each side marked right or wrong. */
export function PairShown({ pair, typed }: { pair: Pick<Pair, 'first' | 'second'>; typed?: PairTyped | null }) {
  return (
    <div className="pair-shown" data-testid="pair-shown">
      <p className="pair-shown__pair" lang="ja">
        {PAIR_SIDES.map((side, i) => (
          <span key={side} className="pair-shown__side">
            {i > 0 && <span className="pair-row__dot">・</span>}
            {written(pair[side])}
          </span>
        ))}
        <PlayPair pair={pair} />
      </p>
      {/* The kana under it, as on the notepad: furigana over 並ぶ would read as if over the kanji alone. */}
      <p className="pair-shown__kana" lang="ja">
        {pair.first.kana}・{pair.second.kana}
      </p>
      {typed && !typed.correct && (
        <p className="small" data-testid="pair-typed">
          You typed{' '}
          <span lang="ja">
            {PAIR_SIDES.map((side, i) => (
              <span key={side}>
                {i > 0 && '・'}
                <span className={typed.right[side] ? 'result--right' : 'result--wrong'}>{typed.typed[side] || '—'}</span>
              </span>
            ))}
          </span>
        </p>
      )}
    </div>
  );
}

/** Plays the pair in its order. */
export function PlayPair({ pair }: { pair: Pick<Pair, 'first' | 'second'> }) {
  return <SpeakButton text={`${pair.first.kana}、${pair.second.kana}`} label="Play the pair" />;
}

/** The pair in use: its first sentence a side, the verb filled in, with the hint for the form. */
export function PairUse({ pair, className }: { pair: Pick<Pair, 'sentences'>; className?: string }) {
  return (
    <>
      {PAIR_SIDES.flatMap((side) =>
        sentencesOf(pair, side)
          .slice(0, 1)
          .map((s) => (
            <p key={side} lang="ja" className={className}>
              {/* Read around the blank, as the test sheet does, so a reading never takes in the answer. */}
              {s.sentence.split(BLANK).map((part, i) => (
                <Fragment key={i}>
                  {i > 0 && s.answer}
                  <RubyText text={part} />
                </Fragment>
              ))}
              {s.hint && <span className="muted"> ({s.hint})</span>}
            </p>
          )),
      )}
    </>
  );
}
