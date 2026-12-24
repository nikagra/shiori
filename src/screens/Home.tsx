import { useEffect, useState, type ReactNode } from 'react';
import { api, type ListSummary, type PageSummary, type Stats } from '../api';
import { Notice, plural } from '../components/ui';
import { nightlyIsStale } from '../../shared/backup';
import { lookUpInBackground } from '../components/DictSearch';
import { KanjiTestCard } from '../components/KanjiTestCard';
import { useOnSheetClosed } from '../components/DictSheet';
import { reviewCountText, reviewHref, useKanjiReviewCount, usePairReviewCount, type Count, type ReviewKind } from '../components/dailyReview';
import { batchHref, pairGroupHref } from '../nav';
import { nextGroup, pairGroups } from '../../shared/pairReview';
import { pairText, type PairSetDetail } from '../../shared/pairs';
import { lessonName, nextInCourse, type CourseSummary } from '../../shared/kanjiCourse';
import { STAGE_LABEL } from './Pages';
import { ListeningCard, useListeningToday } from '../components/ListeningToday';

// Today (#/; Mikita, 17 Dec 2026: Home and Review in one): the day's review
// of every kind of practice behind one button, then what there is to learn
// next of each kind, then what's coming up. Each kind's own screens are its
// tab (Words, Kanji).

export function Home() {
  const [stats, setStats] = useState<Stats | null>(null);
  /** null while loading; the Words row waits for it, so it doesn't offer a new page while one is under way. */
  const [pages, setPages] = useState<PageSummary[] | null>(null);
  const [lists, setLists] = useState<ListSummary[]>([]);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** When the last nightly copy was saved, if newer runs have failed. Full details are in Settings › Backup. */
  const [backupStale, setBackupStale] = useState<string | null>(null);
  /** Kanji and pairs due today, once one is introduced; null leaves them out. */
  const kanji = useKanjiReviewCount();
  const pairs = usePairReviewCount();
  /** Today's listening; left out until a test is added. */
  const listening = useListeningToday();
  /** The first pair set with a group to learn, for "Learn new". */
  const [pairSet, setPairSet] = useState<PairSetDetail | null>(null);

  const load = () => {
    api.stats().then(setStats, (e: Error) => setError(e.message));
    // The rows of "Learn new" are ways in: one that can't load is left out.
    api.pages().then(setPages, () => undefined);
    api.lists().then(setLists, () => undefined);
    api.kanjiCourses().then(setCourses, () => undefined);
    // The first set with a group to learn; a set that can't load is passed over.
    api.pairSets().then(
      async (sets) => {
        const details = await Promise.all(sets.map((s) => api.pairSet(s.id).catch(() => null)));
        setPairSet(details.find((d) => d && nextGroup(d.pairs)) ?? null);
      },
      () => undefined,
    );
  };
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
          <KanjiRow courses={courses} />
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

/** A row of "Learn new": what it is, and the next thing to learn of it. */
function LearnRow({ kind, href, testId, children }: { kind: string; href: string; testId: string; children: ReactNode }) {
  return (
    <li>
      <a className="list-item" href={href} data-testid={testId}>
        <span>
          <strong>{kind}</strong>
          <br />
          <span className="muted small">{children}</span>
        </span>
        <span aria-hidden="true">›</span>
      </a>
    </li>
  );
}

/** A page under way, or else a new page from the list next in turn, or words to check or add first. */
function WordsRow({ stats, pages, lists }: { stats: Stats; pages: PageSummary[]; lists: ListSummary[] }) {
  const page = pages.find((p) => p.stage !== 'graduated');
  // Leeches put back to relearn wait for a new page: said either way, so they aren't forgotten behind a page under way.
  const relearn = lists.reduce((n, l) => n + l.counts.relearn, 0);
  const leeches = relearn > 0 && <span data-testid="learn-relearn">{`, ${plural(relearn, 'leech', 'leeches')} to relearn on a new page`}</span>;
  if (page)
    return (
      <LearnRow kind="Words" href={`#/pages/${page.id}`} testId="learn-words">
        Page {page.number}
        {page.listName && ` · ${page.listName}`} · {STAGE_LABEL[page.stage]}
        {leeches}
      </LearnRow>
    );
  const next = lists.find((l) => l.next);
  if (stats.inbox > 0)
    return (
      <LearnRow kind="Words" href="#/words" testId="learn-words">
        {next ? `New page from ${next.name} · ${next.counts.inbox} waiting` : `New page · ${stats.inbox} waiting`}
        {leeches}
      </LearnRow>
    );
  if (stats.toCheck > 0)
    return (
      <LearnRow kind="Words" href="#/check" testId="learn-words">
        {stats.toCheck} imported, to check
      </LearnRow>
    );
  return (
    <LearnRow kind="Words" href="#/dict" testId="learn-words">
      No words waiting. Add some from the dictionary
    </LearnRow>
  );
}

/** The next batch of the first course that has one; none once every kanji is introduced. */
function KanjiRow({ courses }: { courses: CourseSummary[] }) {
  for (const course of courses) {
    const next = nextInCourse(course);
    if (!next) continue;
    return (
      <LearnRow kind="Kanji" href={batchHref(next.lesson.id, next.batch)} testId="learn-kanji">
        {course.name} · {lessonName(next.lesson.label)} batch {next.batch} (<span lang="ja">{next.kanji.join(' ')}</span>)
      </LearnRow>
    );
  }
  return null;
}

/** The next group to learn of the first pair set that has one. */
function PairsRow({ set }: { set: PairSetDetail }) {
  const n = nextGroup(set.pairs)!;
  return (
    <LearnRow kind="Pairs" href={pairGroupHref(set.id, n)} testId="learn-pairs">
      {set.name} · group {n} (<span lang="ja">{pairGroups(set.pairs)[n - 1].map(pairText).join('、')}</span>)
    </LearnRow>
  );
}
