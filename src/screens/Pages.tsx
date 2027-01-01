import { useEffect, useState } from 'react';
import { api, type ListSummary, type PageSummary, type Stats } from '../api';
import { BackLink, Notice, plural } from '../components/ui';
import { STAGE_LABEL } from '../components/LearnNext';
import { useOnSheetClosed } from '../components/DictSheet';
import { navigate } from '../nav';
import { useSettings } from '../settings';
import { newWordsReached } from '../../shared/study';

/** Above this many reviews, a new page would pile on more than a short session can hold. */
const BUSY_REVIEWS = 60;

export function Pages() {
  const [pages, setPages] = useState<PageSummary[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [lists, setLists] = useState<ListSummary[] | null>(null);
  /** The list to take words from; 'auto' lets the server pick. */
  const [from, setFrom] = useState<number | 'auto'>('auto');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Past today's new words, "anyway" was pressed. */
  const [moreToday, setMoreToday] = useState(false);
  const [settings] = useSettings();

  const load = () =>
    Promise.all([api.pages(), api.stats(), api.lists()]).then(
      ([p, s, l]) => {
        setPages(p);
        setStats(s);
        setLists(l);
      },
      (e: Error) => setError(e.message),
    );
  useEffect(() => {
    load();
  }, []);
  // Words added from the dictionary sheet wait for a page once it closes.
  useOnSheetClosed(load);

  async function create() {
    setBusy(true);
    try {
      const page = await api.createPage(settings.pageSize, from === 'auto' ? null : from);
      navigate(`/pages/${page.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const back = <BackLink href="#/study">Study</BackLink>;
  if (error || !pages || !stats || !lists)
    return (
      <div className="stack">
        {back}
        {error ? <Notice kind="error">{error}</Notice> : <p className="muted">Loading…</p>}
      </div>
    );

  const waiting = lists.filter((l) => !l.archived && l.counts.inbox > 0);
  const next = lists.find((l) => l.next);
  const chosen = from === 'auto' ? next : waiting.find((l) => l.id === from);

  // Once today's new words reach the setting, ask before another page.
  const asking = newWordsReached(stats.newWordsToday, stats.newWordsPerDay) && !moreToday;
  const askFirst = (
    <>
      <Notice>
        You've started {stats.newWordsToday} new words today, your daily {stats.newWordsPerDay}. More pages today mean more reviews tomorrow, and new
        words stick better with room to review them.
      </Notice>
      <button className="button" onClick={() => setMoreToday(true)}>
        Start another page anyway
      </button>
    </>
  );

  const inProgress = pages.filter((p) => p.stage !== 'graduated');
  const learned = pages.filter((p) => p.stage === 'graduated');

  return (
    <div className="stack">
      {back}
      <h1>Words</h1>

      {inProgress.length > 0 && (
        <section className="stack stack--tight" aria-label="In progress">
          <h2>In progress</h2>
          {inProgress.map((p) => (
            <PageLink key={p.id} page={p} />
          ))}
        </section>
      )}

      <section className="card stack">
        <h2>New page</h2>
        {stats.inbox === 0 ? (
          <>
            <p className="muted">
              No words waiting. {stats.toCheck > 0 ? <a href="#/check">Check imported words</a> : <a href="#/dict">Add words</a>} first.
            </p>
            {stats.toCheck > 0 &&
              (asking ? (
                askFirst
              ) : (
                <a href="#/pages/new" className="link-button">
                  Or pick words to check for a page yourself
                </a>
              ))}
          </>
        ) : (
          <>
            <p>
              <strong>{stats.inbox}</strong> words waiting. A page takes the next ones from one list, in the order you met them.
            </p>
            <label className="field">
              <span>From list</span>
              <select value={from} onChange={(e) => setFrom(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}>
                <option value="auto">{next ? `Pick for me (${next.name})` : 'Pick for me'}</option>
                {waiting.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}: {l.counts.inbox} waiting{l.paused ? ', paused' : ''}
                  </option>
                ))}
              </select>
            </label>
            {chosen && chosen.counts.relearn > 0 && (
              <p data-testid="relearn-first">
                {chosen.counts.relearn <= settings.pageSize
                  ? `${plural(chosen.counts.relearn, 'leech', 'leeches')} to relearn from ${chosen.name} ${chosen.counts.relearn === 1 ? 'goes' : 'go'} first on this page.`
                  : `${chosen.counts.relearn} leeches to relearn from ${chosen.name}: the first ${settings.pageSize} go on this page, the rest on the next.`}
              </p>
            )}
            {from === 'auto' && !next && (
              <Notice>Every list with words waiting is paused. Pick one above, or unpause it in <a href="#/lists">Lists</a>.</Notice>
            )}
            {stats.reviewsDue > BUSY_REVIEWS && (
              <Notice>You have {stats.reviewsDue} reviews today. New words stick better when reviews are under control; consider reviewing first.</Notice>
            )}
            <p className="muted small" data-testid="page-size">
              {settings.pageSize} words per page, {stats.newWordsPerDay} new words a day ({stats.newWordsToday} today). Change them in{' '}
              <a href="#/settings">Settings</a>.
            </p>
            {asking ? (
              askFirst
            ) : (
              <>
                <button className="button button--primary" disabled={busy || !chosen} onClick={create}>
                  Start a new page
                </button>
                <a href={chosen ? `#/pages/new/${chosen.id}` : '#/pages/new'} className="button">
                  Pick the words yourself
                </a>
              </>
            )}
          </>
        )}
      </section>

      {learned.length > 0 && (
        <details className="more" data-testid="learned-pages">
          <summary>Learned pages ({learned.length})</summary>
          <div className="stack stack--tight">
            {learned.map((p) => (
              <PageLink key={p.id} page={p} />
            ))}
          </div>
        </details>
      )}

      <section className="card stack stack--tight" aria-label="Practise">
        <h2>Practise</h2>
        <p className="muted small">Learned pages again, shuffled. It doesn’t change your reviews.</p>
        <a href="#/practise" className="button">
          Practise learned pages
        </a>
      </section>

      <section className="stack stack--tight" aria-label="Lists">
        <div className="row row--between">
          <h2>Lists</h2>
          <a href="#/dict" className="link-button">
            Add words
          </a>
        </div>
        {lists
          .filter((l) => !l.archived)
          .map((l) => (
            <a key={l.id} href={`#/lists/${l.id}`} className="list-item" data-testid="words-list">
              <span>
                <strong>{l.name}</strong>
                {l.counts.inbox > 0 && <span className="muted"> · {l.counts.inbox} waiting</span>}
                {l.paused && <span className="muted"> · paused</span>}
              </span>
              <span aria-hidden="true">›</span>
            </a>
          ))}
        {stats.toCheck > 0 && (
          <a href="#/check" className="list-item" data-testid="words-to-check">
            <span>
              <strong>{stats.toCheck}</strong> imported, to check
            </span>
            <span aria-hidden="true">›</span>
          </a>
        )}
        <a href="#/lists" className="link-button">
          All lists, weights and weekly targets
        </a>
      </section>
    </div>
  );
}

function PageLink({ page }: { page: PageSummary }) {
  return (
    <a href={`#/pages/${page.id}`} className="list-item">
      <span>
        <strong>Page {page.number}</strong>{' '}
        <span className="muted">
          · {page.listName ? `${page.listName} · ` : ''}
          {page.wordCount} words
        </span>
      </span>
      <span className={`badge badge--${page.stage}`}>{STAGE_LABEL[page.stage]}</span>
    </a>
  );
}
