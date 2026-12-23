import { useEffect, useState } from 'react';
import { api, type MissedWord, type PageDetail, type PageSummary } from '../api';
import { inReview } from '../../shared/study';
import { LeechLinks } from '../components/Leeches';
import { ReviewFirst } from '../components/ReviewFirst';
import { BackLink, Notice, plural } from '../components/ui';
import { navigate } from '../nav';
import { startDrill, type DrillState } from '../../shared/pageSession';
import { Drill } from './PageView';

// Practice that doesn't count (Mikita, 27 and 30 Oct): pick one or more
// learned pages and drill their words, shuffled, both directions mixed.
// Nothing is sent: no grades, no misses, no change to when words come back
// (only a furigana peek's kanji hint, as everywhere). What review leaves out
// is left out here too, and leeches are named (Mikita, 23 Nov). Practice is best after review, not before
// (15 Nov), so a nudge shows while reviews are due, and today's review
// misses can be practised on their own.
// #/practise picks the pages; #/practise/3,5 practises pages 3 and 5 (by id);
// #/practise/missed practises the words missed in review today, and
// #/practise/lately the ones missed over the last month, most missed first
// (Mikita, 8 Dec: misses kept over time, not only today).

type Since = 'today' | 'lately';

/** What each set of misses is called. */
const MISSES: Record<Since, { title: string; none: string; left: string; load: () => Promise<MissedWord[]> }> = {
  today: { title: 'Today’s misses', none: 'Nothing missed in review today.', left: 'missed today', load: api.missedToday },
  lately: { title: 'Missed this month', none: 'Nothing missed in the last 30 days.', left: 'missed this month', load: api.missedLately },
};

export function Practice({ ids, missed = null }: { ids: number[]; missed?: Since | null }) {
  if (missed) return <MissedPractice key={missed} since={missed} />;
  return ids.length === 0 ? <PracticePicker /> : <PracticeDrill ids={ids} />;
}

function PracticePicker() {
  const [pages, setPages] = useState<PageSummary[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const [missed, setMissed] = useState(0);
  const [lately, setLately] = useState(0);

  useEffect(() => {
    api.pages().then((p) => setPages(p.filter((x) => x.stage === 'graduated').sort((a, b) => a.number - b.number)), (e: Error) => setError(e.message));
    api.missedToday().then(
      (m) => setMissed(m.length),
      () => undefined,
    );
    api.missedLately().then(
      (m) => setLately(m.length),
      () => undefined,
    );
  }, []);

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!pages) return <p className="muted">Loading…</p>;

  const words = pages.filter((p) => picked.has(p.id)).reduce((n, p) => n + p.wordCount, 0);
  const toggle = (id: number) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };

  return (
    <div className="stack">
      <BackLink href="#/words">Words</BackLink>
      <h1>Practise</h1>
      <p className="muted">
        Pick learned pages to go through again, shuffled, both directions mixed. It isn't counted: review and its schedule stay as they are.
      </p>
      <ReviewFirst />
      {missed > 0 && (
        <section className="card stack stack--tight" aria-label="Today's misses">
          <p data-testid="missed-today">
            You missed {plural(missed, 'word')} in review today. Another go now, while {missed === 1 ? 'it is' : 'they are'} fresh, helps {missed === 1 ? 'it' : 'them'}{' '}
            stick.
          </p>
          <a className="button button--primary button--wide" href="#/practise/missed">
            Practise today’s misses
          </a>
        </section>
      )}
      {/* Shown once it holds more than today's card does. */}
      {lately > missed && (
        <section className="card stack stack--tight" aria-label="Missed this month">
          <p data-testid="missed-lately">
            {plural(lately, 'word')} you missed in review in the last 30 days, or still get wrong more than right in kanji test practice.
          </p>
          <a className="button button--wide" href="#/practise/lately">
            Practise {lately === 1 ? 'it' : 'them'}
          </a>
        </section>
      )}
      {pages.length === 0 ? (
        <Notice>
          No learned pages yet. Finish both steps of a page in <a href="#/words">Words</a> first.
        </Notice>
      ) : (
        <>
          <div className="row row--between">
            <span className="muted small">{plural(pages.length, 'learned page')}</span>
            <button
              type="button"
              className="link-button"
              onClick={() => setPicked(picked.size === pages.length ? new Set() : new Set(pages.map((p) => p.id)))}
            >
              {picked.size === pages.length ? 'Pick none' : 'Pick all'}
            </button>
          </div>
          <ul className="plain-list stack stack--tight" aria-label="Learned pages">
            {pages.map((p) => (
              <li key={p.id}>
                <label className="list-item list-item--check">
                  <span className="toggle">
                    <input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p.id)} />
                    <span>
                      <strong>Page {p.number}</strong>{' '}
                      <span className="muted">
                        · {p.listName ? `${p.listName} · ` : ''}
                        {p.wordCount} words
                      </span>
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <button
            className="button button--primary button--wide"
            disabled={picked.size === 0}
            onClick={() => navigate(`/practise/${pages.filter((p) => picked.has(p.id)).map((p) => p.id).join(',')}`)}
          >
            {picked.size === 0 ? 'Pick a page to practise' : `Practise ${plural(words, 'word')}`}
          </button>
        </>
      )}
    </div>
  );
}

/** Missed words, on their pages: the pages are there for "Where is it on the page?". */
function MissedPractice({ since }: { since: Since }) {
  const { title, none, load } = MISSES[since];
  const [missed, setMissed] = useState<MissedWord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let stale = false;
    load().then(
      (m) => !stale && setMissed(m),
      (e: Error) => !stale && setError(e.message),
    );
    return () => {
      stale = true;
    };
  }, []);
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!missed) return <p className="muted">Loading…</p>;
  if (missed.length === 0)
    return (
      <div className="stack">
        <h1>Practise · {title}</h1>
        <Notice>
          <p data-testid="missed-none">{none}</p>
        </Notice>
        <a className="button button--wide" href="#/practise">
          Pick pages to practise
        </a>
      </div>
    );
  return <PracticeDrill ids={[...new Set(missed.map((m) => m.pageId))]} only={missed.map((m) => m.wordId)} since={since} />;
}

/** Practises the words on pages `ids`, or only words `only` of them, leaving out what review leaves out. */
function PracticeDrill({ ids, only, since = 'today' }: { ids: number[]; only?: number[]; since?: Since }) {
  const [pages, setPages] = useState<PageDetail[] | null>(null);
  const [drill, setDrill] = useState<DrillState | null>(null);
  const [finished, setFinished] = useState(false);
  const [round, setRound] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const start = (from: PageDetail[]) => {
    setDrill(startDrill(practised(from, only).map((w) => w.id), 'shuffled'));
    setFinished(false);
    setRound((r) => r + 1);
  };

  useEffect(() => {
    // Learned pages only, each once; a page deleted since the link was made is left out.
    // A second, late answer (the dev server asks twice) must not reshuffle a drill you've started.
    let stale = false;
    Promise.allSettled([...new Set(ids)].map((id) => api.page(id))).then((results) => {
      if (stale) return;
      const p = results
        .flatMap((r) => (r.status === 'fulfilled' && r.value.stage === 'graduated' ? [r.value] : []))
        .sort((a, b) => a.number - b.number);
      if (p.length === 0) return setError('None of these pages is learned (or they were deleted). Pick learned pages to practise.');
      if (practised(p, only).length === 0)
        return setError(`No word ${only ? MISSES[since].left : 'on these pages'} is in review now (leeches and words set aside are left out). Give a leech a new approach in its list first.`);
      setPages(p);
      start(p);
    });
    return () => {
      stale = true;
    };
  }, [ids.join(','), only?.join(',')]);

  if (error)
    return (
      <div className="stack">
        <Notice kind="error">{error}</Notice>
        <a className="button" href="#/practise">
          Pick pages to practise
        </a>
      </div>
    );
  if (!pages || !drill) return <p className="muted">Loading…</p>;

  const which = only ? MISSES[since].title : pages.length === 1 ? `Page ${pages[0].number}` : `Pages ${pages.map((p) => p.number).join(', ')}`;
  const back = !only && pages.length === 1 ? `#/pages/${pages[0].id}` : '#/practise';
  const leeches = words(pages, only).filter((w) => w.leechAt !== null);
  const leechNote = leeches.length > 0 && (
    <p className="muted small" data-testid="practice-leeches">
      Left out {leeches.length === 1 ? 'a leech' : `${leeches.length} leeches`}, as in review: <LeechLinks words={leeches} />. Tap to give{' '}
      {leeches.length === 1 ? 'it' : 'them'} a new approach.
    </p>
  );

  if (finished) {
    const missed = Object.keys(drill.misses).length;
    return (
      <div className="stack">
        <h1>Practise · {which}</h1>
        <Notice kind="success">
          <p data-testid="practice-done">
            Done: {plural(drill.total, 'card')}
            {missed > 0 ? `, ${plural(missed, 'card')} needed another go` : ', all right first time'}. Nothing was counted.
          </p>
        </Notice>
        {leechNote}
        <button className="button button--primary button--wide" onClick={() => start(pages)}>
          Practise again
        </button>
        <a className="button button--wide" href="#/practise">
          Pick {only ? 'pages' : 'other pages'}
        </a>
      </div>
    );
  }

  return (
    <Drill
      key={round}
      pages={pages}
      title={`Practise · ${which}`}
      practice
      stage="shuffled"
      state={drill}
      onChange={setDrill}
      onDone={() => setFinished(true)}
      onQuit={() => navigate(back.slice(1))}
      note={leechNote}
    />
  );
}

/** The words of `pages` (only those in `only`, when given), each once. */
function words(pages: PageDetail[], only?: number[]) {
  const byId = new Map(pages.flatMap((p) => p.words).map((w) => [w.id, w]));
  return [...byId.values()].filter((w) => !only || only.includes(w.id));
}

/** What gets practised: the words review asks. */
const practised = (pages: PageDetail[], only?: number[]) => words(pages, only).filter(inReview);
