import { useEffect, useState } from 'react';
import { api } from '../api';
import { hashFor } from '../nav';
import { RubyText } from './ui';
import { GRAMMAR_STATE_LABELS, searchGrammar, type GrammarExample, type GrammarPoint, type GrammarState, type GrammarStates } from '../../shared/grammar';

// Pieces of the grammar map (shared/grammar.ts) shared by its screens, the
// Study card, the dictionary's search and Reading's grammar notes.

export const grammarHref = (id?: string) => hashFor(id ? `grammar/${id}` : 'grammar');

/** Your state for every point, and a way to set one; null while loading. */
export function useGrammarStates() {
  const [states, setStates] = useState<GrammarStates | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.grammarStates().then(
      (s) => live && setStates(s),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, []);
  const set = (id: string, state: GrammarState | null) => {
    setError(null);
    return api.setGrammarState(id, state).then(setStates, (e: Error) => setError(e.message));
  };
  return { states, error, set };
}

/** The level as the other screens show it: N5, N4. */
export const LevelBadge = ({ level }: { level: string }) => <span className="badge">{level}</span>;

/** A mark for a point you met at school or know, for lists of points. */
export function StateMark({ state }: { state: GrammarState | undefined }) {
  if (!state) return null;
  return (
    <span className={`badge grammar-state grammar-state--${state}`} data-testid="grammar-state-mark">
      {state === 'known' ? 'Known' : 'At school'}
    </span>
  );
}

/** Not yet, At school, I know it. */
export function StateSwitch({ state, onChange }: { state: GrammarState | undefined; onChange: (s: GrammarState | null) => void }) {
  return (
    <div className="segmented grammar-switch" role="group" aria-label="Where you are with it" data-testid="grammar-state">
      {GRAMMAR_STATE_LABELS.map(([value, label]) => {
        const on = (state ?? null) === value;
        return (
          <button key={label} type="button" className={on ? 'is-active' : ''} aria-pressed={on} onClick={() => !on && onChange(value)}>
            {label}
          </button>
        );
      })}
    </div>
  );
}

/** A point as a row that opens it: its pattern, level, and a line. */
export function PointRow({ point, line, state }: { point: GrammarPoint; line: string; state?: GrammarState }) {
  return (
    <li>
      <a className="list-item" href={grammarHref(point.id)} data-testid="grammar-point-row">
        <span>
          <span lang="ja" className="grammar-pattern">
            {point.pattern}
          </span>{' '}
          <LevelBadge level={point.level} /> <StateMark state={state} />
          <br />
          <span className="muted small">{line}</span>
        </span>
        <span aria-hidden="true">›</span>
      </a>
    </li>
  );
}

export function Examples({ examples }: { examples: GrammarExample[] }) {
  return (
    <ul className="plain-list stack stack--tight" data-testid="grammar-examples">
      {examples.map((e, i) => (
        <li key={i}>
          <p className="grammar-example" lang="ja">
            <RubyText text={e.ja} />
          </p>
          <p className="muted small">{e.en}</p>
        </li>
      ))}
    </ul>
  );
}

/** Points that match a dictionary search (ために, because), above its words. */
export function GrammarMatches({ q }: { q: string }) {
  const found = searchGrammar(q, 3);
  if (!found.length) return null;
  return (
    <section className="card stack stack--tight" aria-label="Grammar" data-testid="dict-grammar">
      <h2>Grammar</h2>
      <ul className="plain-list stack stack--tight">
        {found.map((p) => (
          <PointRow key={p.id} point={p} line={p.meaning} />
        ))}
      </ul>
    </section>
  );
}
