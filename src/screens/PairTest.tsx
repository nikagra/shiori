import { useEffect, useRef, useState } from 'react';
import { bind, unbind } from 'wanakana';
import { api } from '../api';
import { BackLink, Notice, RubyText, plural } from '../components/ui';
import { pairSetHref } from '../nav';
import { BLANK, KIND_INFO, PAIR_SIDES, written, type PairSetDetail, type PairSide } from '../../shared/pairs';
import { checkCell, drawTest, testable, type CellResult, type PairPracticeResult, type TestRow } from '../../shared/pairTest';

// A set's test practice (#/pair-sets/1/test; pairs, phase 2b): the school
// test's sheet (Mikita's L1・L2 自他動詞 mini test): five pairs as a table,
// jidoushi left and tadoushi right, each cell a sentence with the verb blanked
// and an English hint for the form wanted. Fill it in, then check it all at
// once, as on paper. Each side's answer is kept, so the pairs missed come
// first next time; no review grades are sent.

type Answers = Record<string, string>;
const key = (row: number, side: PairSide) => `${row}:${side}`;

export function PairTest({ setId }: { setId: number }) {
  const [set, setSet] = useState<PairSetDetail | null>(null);
  const [missed, setMissed] = useState<Set<number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The sheet and its number: a new sheet is drawn on load and on Another test only, and mounts fresh (its boxes set up for kana anew). */
  const [sheet, setSheet] = useState<{ rows: TestRow[]; n: number } | null>(null);
  useEffect(() => {
    let stale = false;
    // A second, late answer (the dev server asks twice) must not replace a sheet you're filling in.
    Promise.all([api.pairSet(setId), api.pairPracticeMissed()]).then(
      ([s, m]) => {
        if (stale) return;
        const misses = new Set(m.missed);
        setSet(s);
        setMissed(misses);
        setSheet({ rows: drawTest(s.pairs, misses, Math.random), n: 0 });
      },
      (e: Error) => !stale && setError(e.message),
    );
    return () => {
      stale = true;
    };
  }, [setId]);
  const rows = sheet?.rows;

  const back = <BackLink href={pairSetHref(setId)}>{set?.name ?? 'Set'}</BackLink>;
  if (!set || !rows || !missed || !sheet) return <div className="stack">{back}{error ? <Notice kind="error">{error}</Notice> : <p className="muted">Loading…</p>}</div>;

  const ready = set.pairs.filter(testable).length;
  return (
    <div className="stack">
      {back}
      <h1>Test practice</h1>
      {rows.length === 0 ? (
        <Notice>
          <p data-testid="pair-test-empty">
            No pair here has a test sentence on each side yet. Open a pair and add a sentence for its jidoushi and one for its tadoushi, with ＿＿ where the verb goes.
          </p>
        </Notice>
      ) : (
        <>
          <p className="muted small" data-testid="pair-test-about">
            {rows.length === ready ? `All ${plural(ready, 'pair')} with a sentence on each side` : `${rows.length} of the ${ready} pairs with a sentence on each side`}
            {missed.size > 0 && ready > rows.length ? ', missed ones first' : ''}. Write each verb in the form the hint asks for. Not counted in review.
            {set.pairs.some((p) => p.kind === 'confusable') && ' Pairs easy to confuse have no order, so they aren’t asked.'}
          </p>
          <TestSheet
            key={sheet.n}
            rows={rows}
            onChecked={(results) => {
              // Missed ones first in the next sheet, whether or not the save is back by then.
              setMissed((m) => {
                const next = new Set(m);
                for (const r of results) next.delete(r.pairId);
                for (const r of results) if (!r.right) next.add(r.pairId);
                return next;
              });
              api.recordPairPractice(results).catch((e: Error) => setError(`Couldn't save the answers: ${e.message}`));
            }}
            onAgain={() => {
              setError(null);
              setSheet({ rows: drawTest(set.pairs, missed, Math.random), n: sheet.n + 1 });
            }}
          />
          {error && <Notice kind="error">{error}</Notice>}
        </>
      )}
    </div>
  );
}

function TestSheet({ rows, onChecked, onAgain }: { rows: TestRow[]; onChecked: (results: PairPracticeResult[]) => void; onAgain: () => void }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [results, setResults] = useState<Record<string, CellResult> | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => {
    const els = inputs.current.filter((el): el is HTMLInputElement => el !== null);
    for (const el of els) bind(el, { IMEMode: true });
    els[0]?.focus();
    return () => els.forEach((el) => unbind(el));
  }, []);
  const names = KIND_INFO[rows[0].pair.kind];
  const mixed = rows.some((r) => r.pair.kind !== rows[0].pair.kind);

  const check = () => {
    // The boxes hold what wanakana turned the romaji into, which React's state may not have seen.
    const typed: Answers = {};
    rows.forEach((_, i) => PAIR_SIDES.forEach((side, j) => (typed[key(i, side)] = inputs.current[i * 2 + j]?.value ?? answers[key(i, side)] ?? '')));
    setAnswers(typed);
    const out: Record<string, CellResult> = {};
    rows.forEach((r, i) => PAIR_SIDES.forEach((side) => (out[key(i, side)] = checkCell(typed[key(i, side)], r.pair[side], r.cells[side].sentence.answer))));
    setResults(out);
    onChecked(rows.flatMap((r, i) => PAIR_SIDES.map((side) => ({ pairId: r.pair.id, side, right: out[key(i, side)] === 'right' }))));
  };
  const right = results ? Object.values(results).filter((r) => r === 'right').length : 0;

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!results) check();
      }}
    >
      <table className="pair-test" aria-label="Test">
        <thead>
          <tr>
            <th scope="col">{mixed ? 'First' : names.first}</th>
            <th scope="col">{mixed ? 'Second' : names.second}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.pair.id} data-testid="pair-test-row">
              {PAIR_SIDES.map((side, j) => {
                const { sentence } = r.cells[side];
                const [before, ...after] = sentence.sentence.split(BLANK);
                const result = results?.[key(i, side)];
                return (
                  <td key={side} className={result ? `pair-test__cell pair-test__cell--${result}` : 'pair-test__cell'} data-testid="pair-test-cell">
                    <span lang="ja" className="pair-test__sentence">
                      <RubyText text={before} />
                      {result ? (
                        // Checked: what you wrote, in place of the box, so all of it shows.
                        <span className="pair-test__typed" data-testid="pair-test-typed">
                          {answers[key(i, side)] || '—'}
                        </span>
                      ) : (
                        <input
                          ref={(el) => {
                            inputs.current[i * 2 + j] = el;
                          }}
                          lang="ja"
                          aria-label={`${mixed ? KIND_INFO[r.pair.kind][side] : names[side]} ${i + 1}`}
                          className="pair-test__blank"
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="off"
                          spellCheck={false}
                          onChange={(e) => setAnswers({ ...answers, [key(i, side)]: e.target.value })}
                          // Enter goes on to the next blank, as down the sheet; the last one checks.
                          onKeyDown={(e) => {
                            const next = inputs.current[i * 2 + j + 1];
                            if (e.key === 'Enter' && !e.nativeEvent.isComposing && next) {
                              e.preventDefault();
                              next.focus();
                            }
                          }}
                        />
                      )}
                      <RubyText text={after.join(BLANK)} />
                    </span>
                    {sentence.hint && <span className="pair-test__hint small muted">{sentence.hint}</span>}
                    {result && result !== 'right' && (
                      <span className="pair-test__answer small" data-testid="pair-test-answer">
                        {result === 'form' ? 'Right verb, wrong form: ' : ''}
                        <span lang="ja">{sentence.answer}</span>
                        {result === 'wrong' && written(r.pair[side]) !== sentence.answer && (
                          <span className="muted" lang="ja">
                            {' '}
                            ({written(r.pair[side])})
                          </span>
                        )}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {results ? (
        <>
          <Notice kind={right === rows.length * 2 ? 'success' : undefined}>
            <p data-testid="pair-test-score">
              {right} of {rows.length * 2} right.
            </p>
          </Notice>
          <button type="button" className="button button--primary button--wide" onClick={onAgain}>
            Another test
          </button>
        </>
      ) : (
        <button type="submit" className="button button--primary button--wide">
          Check
        </button>
      )}
    </form>
  );
}
