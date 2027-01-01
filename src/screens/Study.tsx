import { useEffect, type ReactNode } from 'react';
import { Notice, plural } from '../components/ui';
import { useOnSheetClosed } from '../components/DictSheet';
import { CourseRow, LearnRow, PairsRow, useLearnNext, WordsRow } from '../components/LearnNext';
import { nextInCourse } from '../../shared/kanjiCourse';
import { grammarHref, useGrammarStates } from '../components/Grammar';
import { GRAMMAR_FAMILIES, GRAMMAR_POINTS, stateCounts } from '../../shared/grammar';

// The Study tab (#/study; Mikita, 1 Jan 2027: the bar had grown to six tabs
// while he mostly uses Today): one card per kind of practice you learn, each
// with its next thing to learn and the way to its own screens. Words, Kanji
// and Pairs keep their screens; the card's heading opens them. Grammar is
// here too (1 Jan 2027), so the bar doesn't grow again.

export function Study() {
  const { stats, pages, lists, courses, pairSets, pairSet, error, load } = useLearnNext();
  useOnSheetClosed(load);
  useEffect(load, []);

  const leeches = stats?.leeches.reduce((n, l) => n + l.count, 0) ?? 0;
  return (
    <div className="stack">
      <h1>Study</h1>
      {/* Only the Words card needs these counts: the other cards are still the way to their screens. */}
      {error && <Notice kind="error">Could not load: {error}</Notice>}

      <StudyCard title="Words" href="#/words" count={stats && plural(stats.learned - leeches, 'word') + ' in review'}>
        {stats && pages && <WordsRow stats={stats} pages={pages} lists={lists} kind={null} />}
        <LearnRow kind={null} href="#/practise">
          Practise learned pages
        </LearnRow>
        <LearnRow kind={null} href="#/lists">
          Lists
        </LearnRow>
      </StudyCard>

      <StudyCard title="Kanji" href="#/kanji-courses" count={courses && plural(courses.length, 'course')}>
        {courses?.map((c) => (
          <CourseRow key={c.id} course={c} kind={null} testId="study-course" />
        ))}
        {courses && !courses.some((c) => nextInCourse(c)) && (
          <LearnRow kind={null} href="#/kanji-courses">
            {courses.length ? 'Every kanji introduced. Add a lesson or a course' : 'Start a course'}
          </LearnRow>
        )}
        <LearnRow kind={null} href="#/kanji-test">
          Kanji test practice
        </LearnRow>
      </StudyCard>

      <StudyCard title="Pairs" href="#/pairs" count={pairSets !== null && plural(pairSets, 'set')}>
        {pairSet ? (
          <PairsRow set={pairSet} kind={null} />
        ) : (
          pairSets !== null && (
            <LearnRow kind={null} href="#/pairs">
              {pairSets ? 'No pairs to learn. Add some to a set' : 'Start a set'}
            </LearnRow>
          )
        )}
      </StudyCard>

      <GrammarCard />
    </div>
  );
}

/** The grammar map: how many points you know, and the way in. */
function GrammarCard() {
  const { states, error, load } = useGrammarStates();
  // A point's state may change in the sheet (from a reading note opened elsewhere).
  useOnSheetClosed(load);
  const counts = states && stateCounts(GRAMMAR_POINTS, states);
  const meaning = GRAMMAR_FAMILIES.filter((f) => f.layer === 'meaning').length;
  return (
    <StudyCard title="Grammar" href={grammarHref()} count={counts && `${counts.known} of ${counts.total} known`}>
      <LearnRow kind={null} href={grammarHref()} testId="study-grammar">
        {`The forms of verbs, adjectives and nouns, particles, and ${meaning} families by what you want to say`}
      </LearnRow>
      {error && <Notice kind="error">Could not load your grammar progress: {error}</Notice>}
    </StudyCard>
  );
}

/** A kind's card: its heading opens its screens; below, the ways in. */
function StudyCard({ title, href, count, children }: { title: string; href: string; count: ReactNode; children: ReactNode }) {
  return (
    <section className="card stack stack--tight" aria-label={title} data-testid="study-card">
      <a className="row row--between study-card__head" href={href}>
        <h2>{title}</h2>
        <span className="muted small">
          {count || ''} <span aria-hidden="true">›</span>
        </span>
      </a>
      <ul className="plain-list stack stack--tight">{children}</ul>
    </section>
  );
}
