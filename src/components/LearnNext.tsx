import { useState, type ReactNode } from 'react';
import { api, type ListSummary, type PageSummary, type Stats } from '../api';
import { plural } from './ui';
import { batchHref, pairGroupHref } from '../nav';
import { nextGroup, pairGroups } from '../../shared/pairReview';
import { pairText, type PairSetDetail } from '../../shared/pairs';
import { lessonName, nextInCourse, type CourseSummary } from '../../shared/kanjiCourse';

// What there is to learn next of each kind of practice: Today's "Learn new"
// and the Study tab's cards show the same rows. On Study the card's heading
// already names the kind, so a row there leaves it out (`kind` null).

/** A page's step, as its badge says it. */
export const STAGE_LABEL = { ordered: 'Step 1 of 2', shuffled: 'Step 2 of 2', graduated: 'Learned' } as const;

/** What the rows need, loaded together; `load` loads it all again (after the dictionary sheet closes). */
export function useLearnNext() {
  const [stats, setStats] = useState<Stats | null>(null);
  /** null while loading; the Words row waits for it, so it doesn't offer a new page while one is under way. */
  const [pages, setPages] = useState<PageSummary[] | null>(null);
  const [lists, setLists] = useState<ListSummary[]>([]);
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  /** How many pair sets there are, and the first with a group to learn. */
  const [pairSets, setPairSets] = useState<number | null>(null);
  const [pairSet, setPairSet] = useState<PairSetDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    api.stats().then(setStats, (e: Error) => setError(e.message));
    // The rows are ways in: one that can't load is left out.
    api.pages().then(setPages, () => undefined);
    api.lists().then(setLists, () => undefined);
    api.kanjiCourses().then(setCourses, () => undefined);
    // The first set with a group to learn; a set that can't load is passed over.
    api.pairSets().then(
      async (sets) => {
        const details = await Promise.all(sets.map((s) => api.pairSet(s.id).catch(() => null)));
        setPairSet(details.find((d) => d && nextGroup(d.pairs)) ?? null);
        // Counted once the sets are read, so "no pairs to learn" doesn't show while they load, or when none could.
        setPairSets(details.some((d) => d) || sets.length === 0 ? sets.length : null);
      },
      () => undefined,
    );
  };
  return { stats, pages, lists, courses, pairSets, pairSet, error, load };
}

/** A row: what it is (unless the card says so), and the next thing to learn of it. */
export function LearnRow({ kind, href, testId, children }: { kind: string | null; href: string; testId?: string; children: ReactNode }) {
  return (
    <li>
      <a className="list-item" href={href} data-testid={testId}>
        {kind ? (
          <span>
            <strong>{kind}</strong>
            <br />
            <span className="muted small">{children}</span>
          </span>
        ) : (
          <span>{children}</span>
        )}
        <span aria-hidden="true">›</span>
      </a>
    </li>
  );
}

/** A page under way, or else a new page from the list next in turn, or words to check or add first. */
export function WordsRow({ stats, pages, lists, kind = 'Words' }: { stats: Stats; pages: PageSummary[]; lists: ListSummary[]; kind?: string | null }) {
  const page = pages.find((p) => p.stage !== 'graduated');
  // Leeches put back to relearn wait for a new page: said either way, so they aren't forgotten behind a page under way.
  const relearn = lists.reduce((n, l) => n + l.counts.relearn, 0);
  const leeches = relearn > 0 && <span data-testid="learn-relearn">{`, ${plural(relearn, 'leech', 'leeches')} to relearn on a new page`}</span>;
  if (page)
    return (
      <LearnRow kind={kind} href={`#/pages/${page.id}`} testId="learn-words">
        Page {page.number}
        {page.listName && ` · ${page.listName}`} · {STAGE_LABEL[page.stage]}
        {leeches}
      </LearnRow>
    );
  const next = lists.find((l) => l.next);
  if (stats.inbox > 0)
    return (
      <LearnRow kind={kind} href="#/words" testId="learn-words">
        {next ? `New page from ${next.name} · ${next.counts.inbox} waiting` : `New page · ${stats.inbox} waiting`}
        {leeches}
      </LearnRow>
    );
  if (stats.toCheck > 0)
    return (
      <LearnRow kind={kind} href="#/check" testId="learn-words">
        {stats.toCheck} imported, to check
      </LearnRow>
    );
  return (
    <LearnRow kind={kind} href="#/dict" testId="learn-words">
      No words waiting. Add some from the dictionary
    </LearnRow>
  );
}

/** A course's next batch; none once every kanji of it is introduced. */
export function CourseRow({ course, kind = 'Kanji', testId }: { course: CourseSummary; kind?: string | null; testId?: string }) {
  const next = nextInCourse(course);
  if (!next) return null;
  return (
    <LearnRow kind={kind} href={batchHref(next.lesson.id, next.batch)} testId={testId}>
      {course.name} · {lessonName(next.lesson.label)} batch {next.batch} (<span lang="ja">{next.kanji.join(' ')}</span>)
    </LearnRow>
  );
}

/** The next group to learn of a pair set. */
export function PairsRow({ set, kind = 'Pairs' }: { set: PairSetDetail; kind?: string | null }) {
  const n = nextGroup(set.pairs)!;
  return (
    <LearnRow kind={kind} href={pairGroupHref(set.id, n)} testId="learn-pairs">
      {set.name} · group {n} (<span lang="ja">{pairGroups(set.pairs)[n - 1].map(pairText).join('、')}</span>)
    </LearnRow>
  );
}
