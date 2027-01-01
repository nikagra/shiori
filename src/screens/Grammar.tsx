import { useState } from 'react';
import { Examples, grammarHref, LevelBadge, PointRow, StateSwitch, useGrammarStates } from '../components/Grammar';
import { BackLink, Notice } from '../components/ui';
import { usePlace, useInSheet } from '../components/DictSheet';
import {
  comparedBy,
  familyPoints,
  grammarFamily,
  grammarPoint,
  GRAMMAR_FAMILIES,
  searchGrammar,
  stateCounts,
  usedIn,
  type GrammarFamily,
  type GrammarPoint,
  type GrammarStates,
} from '../../shared/grammar';

// The grammar map (#/grammar, under Study; shared/grammar.ts): the building
// blocks, then the families by what you want to say. A family
// (#/grammar/reasons) lists its points side by side with how each differs; a
// point (#/grammar/node) says how it attaches to each kind of word, with
// examples, what not to mix it up with and your state. Reading's grammar
// notes open a point in the dictionary's sheet.

export function GrammarMap() {
  const { states, error } = useGrammarStates();
  const [q, setQ] = useState('');
  const found = q.trim() ? searchGrammar(q, 20) : null;
  const layer = (l: GrammarFamily['layer']) => GRAMMAR_FAMILIES.filter((f) => f.layer === l);
  return (
    <div className="stack">
      <BackLink href="#/study">Study</BackLink>
      <h1>Grammar</h1>
      <p className="muted small">
        N5 and N4 grammar in one map: the forms everything is built from, then families of points that do a similar job, side by side.
      </p>
      {error && <Notice kind="error">Could not load your progress: {error}</Notice>}
      <input
        type="search"
        placeholder="ために, because, てから…"
        aria-label="Search grammar"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        data-testid="grammar-search"
      />
      {found ? (
        found.length ? (
          <ul className="plain-list stack stack--tight card" data-testid="grammar-found">
            {found.map((p) => (
              <PointRow key={p.id} point={p} line={p.meaning} state={states?.[p.id]} />
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing on the map matches “{q.trim()}”.</p>
        )
      ) : (
        <>
          <FamilyCards title="Building blocks" families={layer('blocks')} states={states} />
          <FamilyCards title="What you want to say" families={layer('meaning')} states={states} />
        </>
      )}
    </div>
  );
}

function FamilyCards({ title, families, states }: { title: string; families: GrammarFamily[]; states: GrammarStates | null }) {
  return (
    <section className="stack stack--tight" aria-label={title}>
      <h2>{title}</h2>
      <ul className="plain-list grammar-families">
        {families.map((f) => {
          const { own } = familyPoints(f.id);
          const counts = states && stateCounts(own, states);
          return (
            <li key={f.id}>
              <a className="card grammar-family" href={grammarHref(f.id)} data-testid="grammar-family">
                <span className="row row--between">
                  <strong>{f.title}</strong>
                  {counts && (
                    <span className="muted small" data-testid="grammar-family-count">
                      {counts.known} of {counts.total}
                    </span>
                  )}
                </span>
                <span lang="ja" className="muted small grammar-family__patterns">
                  {own.map((p) => p.pattern.replace(/\s*\([^)]*\)/, '')).join(' · ')}
                </span>
                {counts && (
                  <span className="grammar-bar" aria-hidden="true">
                    <i
                      style={{
                        width: `${(100 * counts.known) / counts.total}%`,
                      }}
                    />
                    <i
                      className="grammar-bar__school"
                      style={{
                        width: `${(100 * counts.school) / counts.total}%`,
                      }}
                    />
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** #/grammar/<id>: a family or a point. */
export function GrammarPage({ id }: { id: string }) {
  const family = grammarFamily(id);
  if (family) return <FamilyView family={family} />;
  const point = grammarPoint(id);
  if (point) return <PointView key={id} point={point} />;
  return (
    <div className="stack">
      <BackLink href={grammarHref()}>Grammar</BackLink>
      <Notice kind="error">There’s no “{id}” on the grammar map.</Notice>
    </div>
  );
}

function FamilyView({ family }: { family: GrammarFamily }) {
  const { states, error } = useGrammarStates();
  const { own, linked } = familyPoints(family.id);
  const place = usePlace();
  return (
    <div className="stack">
      {/* In the sheet, the map would leave the page you're reading: Back goes back in the sheet instead. */}
      {useInSheet() ? <BackLink onClick={place.back}>Back</BackLink> : <BackLink href={grammarHref()}>Grammar</BackLink>}
      <h1>{family.title}</h1>
      <p className="muted">{family.intro}</p>
      {error && <Notice kind="error">Could not load your progress: {error}</Notice>}
      <ul className="plain-list stack stack--tight card" data-testid="grammar-family-points">
        {own.map((p) => (
          <PointRow key={p.id} point={p} line={p.gist} state={states?.[p.id]} />
        ))}
      </ul>
      {linked.length > 0 && (
        <section className="stack stack--tight" aria-label="Also here">
          <h2>Also here</h2>
          <ul className="plain-list stack stack--tight card">
            {linked.map((p) => (
              <PointRow key={p.id} point={p} line={`${p.gist} (in ${grammarFamily(p.family)?.title})`} state={states?.[p.id]} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function PointView({ point }: { point: GrammarPoint }) {
  const { states, error, set } = useGrammarStates();
  const family = grammarFamily(point.family)!;
  const builtOn = usedIn(point.id);
  const compare = [
    ...(point.compare ?? []).map((c) => ({
      p: grammarPoint(c.id)!,
      note: c.note,
    })),
    ...comparedBy(point.id).map((p) => ({
      p,
      note: p.compare!.find((c) => c.id === point.id)!.note,
    })),
  ];
  return (
    <div className="stack">
      <BackLink href={grammarHref(family.id)}>{family.title}</BackLink>
      <div className="row row--between">
        <h1 lang="ja">{point.pattern}</h1>
        <LevelBadge level={point.level} />
      </div>
      <p>{point.meaning}</p>

      <section className="card stack stack--tight" aria-label="How it’s made">
        <h2>{family.layer === 'blocks' ? 'How to make it' : 'How it attaches'}</h2>
        <dl className="grammar-forms" data-testid="grammar-forms">
          {point.forms.map((f, i) => (
            <div key={i} className="grammar-forms__row">
              <dt>{f.with}</dt>
              <dd lang="ja">
                {f.block ? (
                  <a href={grammarHref(f.block)} data-testid="grammar-block-link">
                    {f.how}
                  </a>
                ) : (
                  f.how
                )}
                {f.eg && <span className="muted"> · {f.eg}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <Examples examples={point.examples} />

      {compare.length > 0 && (
        <section className="card stack stack--tight" aria-label="Don’t mix up">
          <h2>Don’t mix up</h2>
          <ul className="plain-list stack stack--tight">
            {compare.map(({ p, note }) => (
              <li key={p.id} data-testid="grammar-compare">
                <a href={grammarHref(p.id)} lang="ja">
                  {p.pattern}
                </a>
                : {note}
              </li>
            ))}
          </ul>
        </section>
      )}

      {builtOn.length > 0 && (
        <section className="card stack stack--tight" aria-label="Used in">
          <h2>Used in</h2>
          <p className="grammar-used-in" lang="ja" data-testid="grammar-used-in">
            {builtOn.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ' · '}
                <a href={grammarHref(p.id)}>{p.pattern}</a>
              </span>
            ))}
          </p>
        </section>
      )}

      {(point.also ?? []).length > 0 && (
        <p className="muted small">
          Also in{' '}
          {point.also!.map((f, i) => (
            <span key={f}>
              {i > 0 && ', '}
              <a href={grammarHref(f)}>{grammarFamily(f)?.title}</a>
            </span>
          ))}
          .
        </p>
      )}

      {error && <Notice kind="error">{error}</Notice>}
      {states && <StateSwitch state={states[point.id]} onChange={(s) => void set(point.id, s)} />}
    </div>
  );
}
