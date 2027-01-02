import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { addManyHref } from '../nav';
import { Notice } from './ui';
import { namedList } from './FileWords';
import { daysAgo, NEWS_LIST, NHK_EASY_URL, NUDGE_DAYS, nudgeDue, type NewsChange, type NewsState } from '../../shared/news';

// Easy news (shared/news.ts): a card on the Reading tab, and a line on Today
// when a week has passed without a story or a "Not now". Nothing here is
// ever due.

function useNews() {
  const [news, setNews] = useState<NewsState | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.news().then(setNews, (e: Error) => setError(e.message));
  }, []);
  /** Only the latest change's answer counts, so quick taps can't land out of order. */
  const latest = useRef(0);
  const change = (c: NewsChange) => {
    const mine = ++latest.current;
    // The box shows its new state at once; after a failure the saved state is loaded again.
    if ('weeklyReminder' in c) setNews((n) => n && { ...n, weeklyReminder: c.weeklyReminder });
    return api.changeNews(c).then(
      (n) => {
        if (mine !== latest.current) return;
        setNews(n);
        setError(null);
      },
      (e: Error) => {
        if (mine !== latest.current) return;
        setError(`Not saved: ${e.message}`);
        api.news().then((n) => mine === latest.current && setNews(n), () => undefined);
      },
    );
  };
  return { news, error, change };
}

const OpenNhk = ({ primary = false }: { primary?: boolean }) => (
  <a className={primary ? 'button button--primary' : undefined} href={NHK_EASY_URL} target="_blank" rel="noreferrer" data-testid="news-open">
    Open NHK Easy
  </a>
);

/** On the Reading tab: the site, a story read, its words to the News list, and the reminder. */
export function NewsCard() {
  const { news, error, change } = useNews();
  const [toWords, setToWords] = useState<string | null>(null);

  async function addWords() {
    setToWords(null);
    try {
      // Without the list (archived), Add many words offers your last one; its heading says which.
      location.hash = addManyHref({ list: await namedList(NEWS_LIST) });
    } catch (e) {
      setToWords((e as Error).message);
    }
  }

  return (
    <section className="card stack stack--tight" aria-label="Easy news" data-testid="news-card">
      <h2>Easy news</h2>
      <p className="muted small">
        A story from NHK in easy Japanese, with furigana, whenever you like. Pick one about something you care about; a headline and its first lines are enough.
      </p>
      {news && (
        <p className="small" data-testid="news-last">
          {news.lastReadAt ? `Last story: ${daysAgo(news.lastReadAt, new Date())}.` : 'No story yet.'}
        </p>
      )}
      <p className="row">
        <OpenNhk primary />
        <button type="button" className="button" disabled={!news} onClick={() => change({ read: true })} data-testid="news-read">
          I read one
        </button>
      </p>
      <p className="small">
        <button type="button" className="link-button" onClick={() => void addWords()} data-testid="news-add-words">
          Add words from a story
        </button>{' '}
        <span className="muted">to {NEWS_LIST}: paste them one per line.</span>
      </p>
      <label className="toggle small">
        <input
          type="checkbox"
          checked={news?.weeklyReminder ?? true}
          disabled={!news}
          onChange={(e) => change({ weeklyReminder: e.target.checked })}
          data-testid="news-reminder"
        />
        Say so on Today after {NUDGE_DAYS} days without a story
      </label>
      {(error || toWords) && <Notice kind="error">{error ?? toWords}</Notice>}
    </section>
  );
}

/** On Today, after NUDGE_DAYS without a story or a "Not now": one line, until you answer it. */
export function NewsNudge() {
  const { news, error, change } = useNews();
  // A failed load leaves Today quiet; a failed answer keeps the line, saying so.
  if (!news || !nudgeDue(news, new Date())) return null;
  return (
    <p className="small" data-testid="news-nudge">
      A news story this week? <OpenNhk /> ·{' '}
      <button type="button" className="link-button" onClick={() => change({ read: true })} data-testid="news-nudge-read">
        I read one
      </button>{' '}
      ·{' '}
      <button type="button" className="link-button" onClick={() => change({ notNow: true })} data-testid="news-not-now">
        Not now
      </button>
      {error && (
        <span className="error" data-testid="news-nudge-error">
          {' '}
          {error}
        </span>
      )}
    </p>
  );
}
