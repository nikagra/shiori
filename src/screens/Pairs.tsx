import { useEffect, useState } from 'react';
import { api } from '../api';
import { BackLink, DangerButton, DangerZone, Notice, plural, SpeakButton } from '../components/ui';
import { SelfTest } from '../components/StudyPage';
import { usePairReviewCount } from '../components/dailyReview';
import type { Cover } from '../components/PageGrid';
import { newPairHref, pairGroupHref, pairHref, pairSetHref } from '../nav';
import { nextGroup, pairGroups } from '../../shared/pairReview';
import { BLANK, KIND_INFO, MAX_PAIR_TEXT, PAIR_SIDES, pairText, sentencesOf, written, type Pair, type PairSetDetail, type PairSetSummary } from '../../shared/pairs';

// Pairs (#/pairs, the Pairs tab; Mikita, 17-19 Dec 2026): pairs of words
// learned as one unit, in sets you define (a class's pairs for a test). The
// editor is in PairEditor.tsx.

/** The Pairs tab: your sets, and a new one. */
export function Pairs() {
  const [sets, setSets] = useState<PairSetSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const review = usePairReviewCount();
  const load = () => api.pairSets().then(setSets, (e: Error) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  return (
    <div className="stack">
      <h1>Pairs</h1>
      <p className="muted small">
        Each pair is learned as one item, in its order: jidoushi first, then tadoushi (開く・開ける). There is no rule for which verb is which, so the pair
        is what you remember.
      </p>
      {review && (
        <section className="card stack stack--tight" aria-label="Pair review">
          {review.due > 0 ? (
            <a className="button button--primary button--wide" href="#/pair-review" data-testid="review-pairs">
              Review {plural(review.due, 'pair')}
            </a>
          ) : (
            <p className="small" data-testid="pairs-reviewed">No pairs due. {plural(review.introduced, 'pair')} in review.</p>
          )}
        </section>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {!sets
        ? !error && <p className="muted">Loading…</p>
        : sets.map((s) => (
            <a key={s.id} className="card list-item" href={pairSetHref(s.id)} data-testid="pair-set">
              <span>
                <strong>{s.name}</strong>
                <br />
                <span className="muted small">{plural(s.count, 'pair')}</span>
              </span>
              <span aria-hidden="true">›</span>
            </a>
          ))}

      <details className="more" open={sets?.length === 0}>
        <summary>New set</summary>
        <form
          className="stack stack--tight"
          aria-label="New set"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            api.createPairSet(name).then(
              ({ id }) => {
                window.location.hash = pairSetHref(id);
              },
              (err: Error) => setError(err.message),
            );
          }}
        >
          <p className="muted small">A set is the pairs you learn together, such as the ones a class test covers. A pair can be in several sets.</p>
          <input aria-label="Set name" placeholder="e.g. L1・L2 自他動詞" value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_PAIR_TEXT} />
          <button className="button" disabled={!name.trim()}>
            Add set
          </button>
        </form>
      </details>
    </div>
  );
}

/**
 * One pair as a row of the notepad: the pair in its order, and its meanings.
 * `setId`: the row links to the pair's editor (null while learning a group,
 * where nothing links away). `details`: its hook and a sentence a side under it.
 */
function PairRow({ pair, setId, details, cover, flipped, onTap }: { pair: Pair; setId: number | null; details: boolean; cover: Cover | null; flipped: boolean; onTap: () => void }) {
  const hidePair = cover === 'japanese' && !flipped;
  const hideMeaning = cover === 'meaning' && !flipped;
  const body = (
    <>
      <span className="pair-row__pair" lang="ja">
        {hidePair ? (
          <span className="pair-row__covered">?</span>
        ) : (
          <>
            {/* Each word stays whole; a narrow screen breaks the pair at its dot. */}
            <span className="pair-row__words">
              <span>{written(pair.first)}</span>
              <span className="pair-row__dot">・</span>
              <span>{written(pair.second)}</span>
            </span>
            <span className="pair-row__kana">
              <span>{pair.first.kana}</span>・<span>{pair.second.kana}</span>
            </span>
          </>
        )}
      </span>
      <span className="pair-row__meaning">
        {hideMeaning ? (
          <span className="pair-row__covered">?</span>
        ) : (
          <>
            <span>{pair.first.meaning}</span>
            <span>{pair.second.meaning}</span>
          </>
        )}
      </span>
    </>
  );
  // The sentences give the pair away, so they're covered with it.
  const more = details && !hidePair && (pair.hook || pair.sentences.length > 0);
  return (
    <li className="pair-row" data-testid="pair-row">
      {cover || setId === null ? (
        <button type="button" className="pair-row__body" aria-pressed={cover ? flipped : undefined} disabled={!cover} onClick={onTap}>
          {body}
        </button>
      ) : (
        <a className="pair-row__body" href={pairHref(pair.id, setId)}>
          {body}
        </a>
      )}
      {!hidePair && <SpeakButton text={`${pair.first.kana}、${pair.second.kana}`} label="Play the pair" />}
      {more && (
        <div className="pair-row__more small">
          {pair.hook && <p className="muted">{pair.hook}</p>}
          {PAIR_SIDES.flatMap((side) =>
            sentencesOf(pair, side)
              .slice(0, 1)
              .map((s) => (
                <p key={side} lang="ja" className="pair-use">
                  {s.sentence.replace(BLANK, s.answer)}
                  {s.hint && <span className="muted"> ({s.hint})</span>}
                </p>
              )),
          )}
        </div>
      )}
    </li>
  );
}

/**
 * Pairs as a notepad, each in its order next to its meanings (Mikita, 17
 * Dec: how he learns them on paper). Cover one side and go through them; tap
 * a row to turn it over. `setId`: rows link to their editor (null: they don't).
 */
export function PairNotepad({ pairs, setId, details = false }: { pairs: Pair[]; setId: number | null; details?: boolean }) {
  const [cover, setCover] = useState<Cover | null>(null);
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  const turnOver = (pairId: number) => {
    const next = new Set(flipped);
    if (!next.delete(pairId)) next.add(pairId);
    setFlipped(next);
  };
  const kinds = new Set(pairs.map((p) => p.kind));
  const only = kinds.size === 1 ? KIND_INFO[[...kinds][0]] : null;
  return (
    <>
      <SelfTest
        cover={cover}
        onCover={(c) => {
          setCover(c);
          setFlipped(new Set());
        }}
        labels={{ meaning: 'Hide meanings', japanese: 'Hide pairs' }}
        allFlipped={pairs.every((p) => flipped.has(p.id))}
        onCoverAll={() => setFlipped(new Set())}
        idleHint={setId === null ? null : 'Tap a pair to change it.'}
      />
      {only && <p className="muted small">{only.order}</p>}
      <ol className="pair-list" aria-label="Pairs">
        {pairs.map((p) => (
          <PairRow key={p.id} pair={p} setId={setId} details={details} cover={cover} flipped={flipped.has(p.id)} onTap={() => turnOver(p.id)} />
        ))}
      </ol>
    </>
  );
}

/** A set's page (#/pair-sets/1): its groups to learn, then its pairs as a notepad. */
export function PairSet({ id }: { id: number }) {
  const [set, setSet] = useState<PairSetDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  useEffect(() => {
    api.pairSet(id).then(
      (s) => {
        setSet(s);
        setName(s.name);
      },
      (e: Error) => setError(e.message),
    );
  }, [id]);

  const back = <BackLink href="#/pairs">Pairs</BackLink>;
  if (!set) return <div className="stack">{back}{error ? <Notice kind="error">{error}</Notice> : <p className="muted">Loading…</p>}</div>;

  const groups = pairGroups(set.pairs);
  return (
    <div className="stack">
      {back}
      <h1>{set.name}</h1>
      {error && <Notice kind="error">{error}</Notice>}
      {groups.length > 0 && <PairGroups setId={set.id} groups={groups} next={nextGroup(set.pairs)} />}
      {set.pairs.length > 0 ? <PairNotepad pairs={set.pairs} setId={set.id} /> : <p className="muted">No pairs yet.</p>}
      <a className="button button--primary button--wide" href={newPairHref(set.id)}>
        Add a pair
      </a>

      <details className="more">
        <summary>Rename or delete the set</summary>
        <form
          className="stack stack--tight"
          aria-label="Rename the set"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            api.renamePairSet(set.id, name).then(
              () => setSet({ ...set, name: name.trim().replace(/\s+/g, ' ') }),
              (err: Error) => setError(err.message),
            );
          }}
        >
          <input aria-label="Set name" value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_PAIR_TEXT} />
          <button className="button" disabled={!name.trim() || name.trim() === set.name}>
            Rename
          </button>
        </form>
        <DangerZone>
          <DangerButton
            confirm={`Delete ${set.name}? Its pairs that are in no other set are deleted with it.`}
            onConfirm={() =>
              api.deletePairSet(set.id).then(
                () => {
                  window.location.hash = '#/pairs';
                },
                (err: Error) => setError(err.message),
              )
            }
          >
            Delete set
          </DangerButton>
        </DangerZone>
      </details>
    </div>
  );
}

/** A set's groups to learn: the next one as a button, and all of them folded, with how far each is. */
function PairGroups({ setId, groups, next }: { setId: number; groups: Pair[][]; next: number | null }) {
  return (
    <section className="card stack stack--tight" aria-label="Learn">
      {next ? (
        <a className="button button--primary button--wide" href={pairGroupHref(setId, next)} data-testid="learn-group">
          Learn group {next} of {groups.length}
        </a>
      ) : (
        <p data-testid="groups-done">Every pair here is learned and in review.</p>
      )}
      <details>
        <summary className="small">All {plural(groups.length, 'group')}</summary>
        <ol className="plain-list small stack stack--tight" aria-label="Groups">
          {groups.map((g, i) => (
            <li key={i}>
              <a href={pairGroupHref(setId, i + 1)}>
                Group {i + 1}: <span lang="ja">{g.map(pairText).join('、')}</span>
              </a>
              {g.every((p) => p.introduced) ? <span className="muted"> · in review</span> : g.some((p) => p.introduced) && <span className="muted"> · partly learned</span>}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
