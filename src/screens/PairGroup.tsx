import { useEffect, useState } from 'react';
import { api } from '../api';
import { PairBoxes, PairMeanings, PairShown } from '../components/PairAnswer';
import { BackLink, Notice, plural, Progress } from '../components/ui';
import { pairGroupHref, pairSetHref } from '../nav';
import { checkPair, pairGroups, type PairTyped } from '../../shared/pairReview';
import { shuffle } from '../../shared/pageSession';
import type { Pair, PairSetDetail } from '../../shared/pairs';
import { PairNotepad } from './Pairs';

// One group of a set's pairs to learn (#/pair-sets/1/groups/2; pairs, phase
// 2): the group as a notepad, as a kanji batch's introduction (cover one side
// and go round), then a check that has you type each pair in its order from
// its meanings. A miss is typed once while you look at it and comes back two
// pairs on (or at the end of the check), as on a page. When each pair has been right once, the group
// is introduced: its pairs start review the next day.

type Step = { at: 'learn' } | { at: 'check'; queue: Pair[]; index: number; done: number } | { at: 'done' };

/** Other pairs before a missed one comes back (a page's gap is 5, but a group has at most 4 pairs); at the end of the check if fewer are left. */
const CHECK_GAP = 2;
const backAt = (index: number, length: number) => Math.min(index + 1 + CHECK_GAP, length);

export function PairGroup({ setId, number }: { setId: number; number: number }) {
  const [set, setSet] = useState<PairSetDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>({ at: 'learn' });
  const [saved, setSaved] = useState<'saving' | 'saved' | 'failed' | null>(null);
  useEffect(() => {
    api.pairSet(setId).then(setSet, (e: Error) => setError(e.message));
  }, [setId]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step.at]);

  const back = <BackLink href={pairSetHref(setId)}>{set?.name ?? 'Set'}</BackLink>;
  if (!set) return <div className="stack">{back}{error ? <Notice kind="error">{error}</Notice> : <p className="muted">Loading…</p>}</div>;
  const groups = pairGroups(set.pairs);
  const group = groups[number - 1];
  if (!group) return <div className="stack">{back}<Notice kind="error">This set has no group {number}.</Notice></div>;

  const markIntroduced = () => {
    setSaved('saving');
    api.setPairsIntroduced(
      group.map((p) => p.id),
      true,
    ).then(
      () => setSaved('saved'),
      () => setSaved('failed'),
    );
  };
  const finish = () => {
    setStep({ at: 'done' });
    markIntroduced();
  };
  const place = (
    <p className="small muted" data-testid="group-place">
      Group {number} of {groups.length} · {plural(group.length, 'pair')}
      {group.every((p) => p.introduced) && ' · learned already'}
    </p>
  );

  if (step.at === 'done') {
    const next = number < groups.length ? pairGroupHref(setId, number + 1) : null;
    return (
      <div className="stack">
        {back}
        <h1>Group {number} learned</h1>
        {saved === 'failed' ? (
          <Notice kind="error">
            Couldn't save that the group is learned. Check your connection.{' '}
            <button type="button" className="link-button" onClick={markIntroduced}>
              Try again
            </button>
          </Notice>
        ) : (
          <Notice kind="success">
            <p data-testid="group-done">{saved === 'saved' ? 'These pairs start review tomorrow, both ways: the pair to its meanings, and its meanings to the pair.' : 'Saving…'}</p>
          </Notice>
        )}
        {next && (
          <a className="button button--primary button--wide" href={next}>
            Next group
          </a>
        )}
        <a className="button button--wide" href={pairSetHref(setId)}>
          Back to {set.name}
        </a>
      </div>
    );
  }

  if (step.at === 'check') {
    const pair = step.queue[step.index];
    return (
      <div className="stack">
        {back}
        <div className="row row--between">
          <h1>Group {number} check</h1>
          <span className="muted">
            {step.done} / {group.length}
          </span>
        </div>
        <Progress done={step.done} total={group.length} />
        <CheckPair
          key={`${pair.id}:${step.index}`}
          pair={pair}
          comesBackAfter={backAt(step.index, step.queue.length) - step.index - 1}
          onNext={(right) => {
            const at = backAt(step.index, step.queue.length);
            const queue = right ? step.queue : [...step.queue.slice(0, at), pair, ...step.queue.slice(at)];
            const done = step.done + (right ? 1 : 0);
            if (step.index + 1 >= queue.length) finish();
            else setStep({ at: 'check', queue, index: step.index + 1, done });
          }}
        />
      </div>
    );
  }

  return (
    <div className="stack">
      {back}
      <h1>Learn group {number}</h1>
      {place}
      <p className="muted small">Read each pair aloud in its order with its meanings. Then cover one side and go round until you have them; the check asks each pair from its meanings.</p>
      <PairNotepad pairs={group} setId={null} details />
      <button type="button" className="button button--primary button--wide" onClick={() => setStep({ at: 'check', queue: shuffle([...group], Math.random), index: 0, done: 0 })}>
        Check the group
      </button>
      <button type="button" className="link-button" onClick={finish} data-testid="know-these">
        I know these: start their review
      </button>
    </div>
  );
}

/**
 * One pair of the check: its meanings, type the pair. Right goes on; a miss
 * shows the pair, which you type once while you look at it, and it comes back.
 */
function CheckPair({ pair, comesBackAfter, onNext }: { pair: Pair; comesBackAfter: number; onNext: (right: boolean) => void }) {
  const [typed, setTyped] = useState<PairTyped | null>(null);
  const [copied, setCopied] = useState(0);
  return (
    <>
      <article className="card flash stack" data-testid="pair-check">
        <span className="flash__kind">Type the pair in its order</span>
        <PairMeanings pair={pair} />
        {typed && (
          <div className="flash__answer stack stack--tight">
            <p className={`result ${typed.correct ? 'result--right' : 'result--wrong'}`} data-testid="typed-result">
              {typed.correct ? 'Correct' : 'Not quite'}
            </p>
            <PairShown pair={pair} typed={typed} />
          </div>
        )}
      </article>
      {!typed ? (
        <PairBoxes pair={pair} onCheck={(t) => setTyped(checkPair(pair, t))} />
      ) : typed.correct ? (
        <button type="button" className="button button--primary button--wide" autoFocus onClick={() => onNext(true)}>
          Next
        </button>
      ) : (
        <section className="stack stack--tight" aria-label="Type it once">
          <p className="small" data-testid="encode-prompt">
            Type it once while you look at it. {comesBackAfter > 0 ? `It comes back after ${plural(comesBackAfter, 'other pair')}.` : 'Then it comes back.'}
            {copied > 0 && ' Not quite yet: look again.'}
          </p>
          <PairBoxes key={copied} pair={pair} label="Typed it" onCheck={(t) => (checkPair(pair, t).correct ? onNext(false) : setCopied(copied + 1))} />
        </section>
      )}
    </>
  );
}
