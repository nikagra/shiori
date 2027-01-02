import { useEffect, useState } from 'react';
import { api } from '../api';
import { Notice, plural } from '../components/ui';
import { nightlyIsStale } from '../../shared/backup';
import { lookUpInBackground } from '../components/DictSearch';
import { KanjiTestCard } from '../components/KanjiTestCard';
import { useOnSheetClosed } from '../components/DictSheet';
import { reviewCountText, reviewHref, useKanjiReviewCount, usePairReviewCount, type Count, type ReviewKind } from '../components/dailyReview';
import { nextInCourse, type CourseSummary } from '../../shared/kanjiCourse';
import { CourseRow, PairsRow, useLearnNext, WordsRow } from '../components/LearnNext';
import { ListeningCard, useListeningToday } from '../components/ListeningToday';
import { NewsNudge } from '../components/News';

// Today (#/; Mikita, 17 Dec 2026: Home and Review in one): the day's review
// of every kind of practice behind one button, then what there is to learn
// next of each kind, then what's coming up. Each kind's own screens are on
// the Study tab (Words, Kanji, Pairs).

export function Home() {
  const { stats, pages, lists, courses, pairSet, error, load } = useLearnNext();
  /** When the last nightly copy was saved, if newer runs have failed. Full details are in Settings › Backup. */
  const [backupStale, setBackupStale] = useState<string | null>(null);
  /** Kanji and pairs due today, once one is introduced; null leaves them out. */
  const kanji = useKanjiReviewCount();
  const pairs = usePairReviewCount();
  /** Today's listening; left out until a test is added. */
  const listening = useListeningToday();

  // Words added from the dictionary sheet count once it closes.
  useOnSheetClosed(load);
  useEffect(() => {
    load();
    lookUpInBackground();
    api.nightlyBackups().then(
      (n) => {
        const savedAt = n.latest?.savedAt;
        if (savedAt && nightlyIsStale(savedAt, new Date())) setBackupStale(new Date(savedAt).toLocaleDateString(undefined, { dateStyle: 'medium' }));
      },
      // Settings › Backup reports a failed check; Today stays quiet.
      () => {},
    );
  }, []);

  if (error) return <Notice kind="error">Could not load: {error}</Notice>;
  if (!stats) return <p className="muted">Loading…</p>;

  const empty = stats.toCheck + stats.inbox + stats.learned + stats.pagesInProgress === 0;
  const leeches = stats.leeches.reduce((n, l) => n + l.count, 0);

  return (
    <div className="stack">
      <h1>Today</h1>
      {empty && (
        <Notice>
          <p>Welcome. Start by <a href="#/settings/import">importing a Renshuu list</a>.</p>
        </Notice>
      )}

      <DailyReview words={stats.reviewsDue} kanji={kanji} pairs={pairs} />

      {listening && listening.total > 0 && <ListeningCard day={listening} />}

      <section className="card stack stack--tight" aria-label="Learn new">
        <h2>Learn new</h2>
        <ul className="plain-list stack stack--tight">
          {pages && <WordsRow stats={stats} pages={pages} lists={lists} />}
          {courses && <KanjiRow courses={courses} />}
          {pairSet && <PairsRow set={pairSet} />}
        </ul>
      </section>

      <KanjiTestCard onlyBeforeTest />

      {leeches > 0 && (
        <Notice>
          <p data-testid="home-leeches">
            {plural(leeches, 'word needs', 'words need')}{' '}
            a new approach:{' '}
            {stats.leeches.map((l, i) => (
              <span key={l.listId}>
                {i > 0 && ', '}
                <a href={`#/lists/${l.listId}/leeches`}>
                  {l.listName} ({l.count})
                </a>
              </span>
            ))}
            .
          </p>
        </Notice>
      )}

      {backupStale && (
        <Notice kind="error">
          <p data-testid="home-backup-warning">
            The nightly backup hasn’t run since {backupStale}. Check the Worker logs in Cloudflare, and <a href="#/settings/backup">download a backup</a> meanwhile.
          </p>
        </Notice>
      )}

      <NewsNudge />

      <p className="muted small">
        {plural(stats.learned - leeches, 'word')} in spaced review{kanji ? `, ${plural(kanji.introduced, 'kanji', 'kanji')} introduced` : ''}
        {pairs ? `, ${plural(pairs.introduced, 'pair')} learned` : ''}.
      </p>
    </div>
  );
}

/**
 * One button for the day's review: words, then straight on to kanji, then
 * pairs, each that has some due (#/review?then=kanji,pairs). Each kind can
 * still be reviewed on its own.
 */
function DailyReview({ words, kanji, pairs }: { words: number; kanji: Count; pairs: Count }) {
  const counts: [ReviewKind, number | null][] = [
    ['words', words],
    ['kanji', kanji === undefined ? 0 : (kanji?.due ?? null)],
    ['pairs', pairs === undefined ? 0 : (pairs?.due ?? null)],
  ];
  const shown = counts.filter((c): c is [ReviewKind, number] => c[1] !== null);
  const due = shown.filter(([, n]) => n > 0).map(([kind]) => kind);
  const total = shown.reduce((n, [, d]) => n + d, 0);
  return (
    <section className="card stack stack--tight" aria-label="Daily review" data-testid="daily-review">
      <h2>Daily review</h2>
      {/* Waits for the counts, so an early tap doesn't skip a kind. */}
      {kanji === undefined || pairs === undefined ? (
        <p className="muted small">Loading…</p>
      ) : (
        <>
          <p className="muted small">
            {shown.map(([kind, n], i) => (
              <span key={kind}>
                {i > 0 && ' · '}
                <span data-testid={`due-${kind}`}>{reviewCountText(kind, n)}</span>
              </span>
            ))}
          </p>
          {total > 0 ? (
            <a className="button button--primary button--wide" href={reviewHref(due[0], due.slice(1))} data-testid="start-review">
              Start review: {total}
            </a>
          ) : (
            <p data-testid="review-none">All reviewed. New ones come due tomorrow.</p>
          )}
          {due.length > 1 && (
            <p className="row small">
              {due.map((kind) => (
                <a key={kind} href={reviewHref(kind)}>
                  Only {kind}
                </a>
              ))}
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** The next batch of the first course that has one; none once every kanji is introduced. */
function KanjiRow({ courses }: { courses: CourseSummary[] }) {
  const course = courses.find((c) => nextInCourse(c));
  return course ? <CourseRow course={course} testId="learn-kanji" /> : null;
}
