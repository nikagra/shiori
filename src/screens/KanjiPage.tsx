import { useEffect, useState } from 'react';
import { api, type KanjiPageData } from '../api';
import { DictResults } from '../components/DictSearch';
import { HookField } from '../components/HookEditor';
import { KanjiFacts } from '../components/KanjiFacts';
import { StrokeOrderDetails } from '../components/StrokeOrder';
import { Notice, shortDate, Written } from '../components/ui';
import { dictHref, entryHref, lessonHref, wordHref } from '../nav';
import { lessonHeading, lessonTitle, MAX_LESSON_KANJI, type CourseSummary, type LessonRef } from '../../shared/kanjiCourse';
import { N4_KANJI, N5_KANJI } from '../../shared/furigana';
import { STATE_LABELS } from '../../shared/wordSearch';
import { VECTOR_LABELS, type KanjiReviewInfo } from '../../shared/kanjiReview';
import type { KanjiEntry } from '../../shared/kanjiEntry';

// A kanji's own page, like jisho's (#/kanji/構): what it means, how it's
// read and drawn, your words written with it first (they're your anchors),
// then dictionary words starting with it. Kanji are their own kind of entry,
// linked to words through the characters a word is written with (Mikita,
// 2 Dec).

/** "N4" when the kanji is on Shiori's N5 or N4 list (the lists furigana use). */
const levelOf = (literal: string) => (N5_KANJI.includes(literal) ? 'N5' : N4_KANJI.includes(literal) ? 'N4' : null);

export function KanjiPage({ literal }: { literal: string }) {
  const [data, setData] = useState<KanjiPageData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api.kanjiPage(literal).then(
      (d) => live && setData(d),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [literal]);

  const back = (
    <button type="button" className="link-button link-button--back" onClick={() => (history.length > 1 ? history.back() : (location.hash = dictHref()))}>
      ← Back
    </button>
  );
  if (!data) return <div className="stack">{back}{error ? <Notice kind="error">{error}</Notice> : <p className="muted">Loading…</p>}</div>;

  const { kanji } = data;
  const level = levelOf(literal);
  return (
    <div className="stack">
      {back}
      <section className="kanji-head" aria-label="Kanji">
        <h1 className="kanji-head__char" lang="ja">
          {literal}
        </h1>
        <div className="kanji-head__about stack stack--tight">
          {kanji ? <p className="kanji-head__meanings">{kanji.meanings.join(', ')}</p> : <Notice>This kanji isn't in the dictionary (or the kanji aren't loaded yet).</Notice>}
          {level && <span className="badge">{level}</span>}
        </div>
      </section>

      {kanji && <KanjiFacts kanji={kanji} partPages={data.partPages} />}

      <StrokeOrderDetails literals={[literal]} />

      {kanji && data.review && <KanjiInReview kanji={kanji} review={data.review} onChange={(review) => setData((d) => d && { ...d, review })} />}

      <KanjiLessons literal={literal} lessons={data.lessons} onAdded={(lessons) => setData((d) => d && { ...d, lessons })} />

      <section className="card stack stack--tight" aria-label="Memory hook">
        <HookField
          label={
            <>
              Memory hook for <span lang="ja">{literal}</span>
            </>
          }
          hook={data.hook}
          placeholder="A picture made of its parts: 休, a person resting by a tree"
          save={async (hook) => {
            const saved = await api.setKanjiHook(literal, hook);
            setData((d) => d && { ...d, hook: saved.hook });
            return 'Saved.';
          }}
        />
      </section>

      <section className="stack stack--tight" aria-label="Your words">
        <h2>
          Your words with <span lang="ja">{literal}</span>
        </h2>
        {data.words.length === 0 ? (
          <p className="muted small">None of your words is written with it yet.</p>
        ) : (
          <ul className="word-list" data-testid="kanji-my-words">
            {data.words.map((w) => {
              const head = (
                <>
                  <span className="word-row__jp" lang="ja">
                    <span className="word-row__written">
                      <Written word={w} all />
                    </span>
                    <span className="word-row__kana">{w.kana}</span>
                  </span>
                  <span className="word-row__text">
                    <span className="word-row__meaning">{w.coreMeaning}</span>
                  </span>
                  <span className={`badge badge--state-${w.status}`}>
                    {w.listName ? `${w.listName} · ` : ''}
                    {STATE_LABELS[w.status].toLowerCase()}
                  </span>
                </>
              );
              return (
                <li key={w.id} className="word-row">
                  {w.listId !== null ? (
                    <a className="word-row__head" href={wordHref(w.listId, w.id)}>
                      {head}
                    </a>
                  ) : (
                    <div className="word-row__head">{head}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="stack stack--tight" aria-label="Dictionary words">
        <h2>
          Words starting with <span lang="ja">{literal}</span>
        </h2>
        {data.dictWords.length === 0 ? (
          <p className="muted small">None found in the dictionary.</p>
        ) : (
          <DictResults
            results={{ query: literal, entries: data.dictWords, inflections: [], mine: data.mine }}
            label="Words starting with it"
            href={(e) => entryHref(e.seq)}
            mineLabel={(m) => (m.listName ? `in ${m.listName}` : 'yours')}
          />
        )}
      </section>
    </div>
  );
}

/**
 * The kanji lessons it's taught in, and adding it to a lesson of a course
 * that doesn't teach it yet (Mikita, 8 Dec: lessons are built by attaching
 * kanji from the dictionary). A kanji is in one lesson of a course at most.
 */
function KanjiLessons({ literal, lessons, onAdded }: { literal: string; lessons: LessonRef[]; onAdded: (lessons: LessonRef[]) => void }) {
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [into, setInto] = useState<number | ''>('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.kanjiCourses().then(setCourses, (e: Error) => setError(e.message));
  }, []);
  if (!courses || courses.length === 0) return error ? <Notice kind="error">{error}</Notice> : null;
  const open = courses
    .filter((c) => !lessons.some((l) => l.courseId === c.id))
    .flatMap((c) => c.lessons.filter((l) => [...l.kanji].length < MAX_LESSON_KANJI).map((l) => ({ course: c, lesson: l })));

  const add = async () => {
    const pick = open.find((o) => o.lesson.id === into);
    if (!pick) return;
    setBusy(true);
    setError(null);
    try {
      await api.updateKanjiLesson(pick.lesson.id, { kanji: pick.lesson.kanji + literal, was: pick.lesson.kanji });
      onAdded((await api.kanjiPage(literal)).lessons);
      setInto('');
    } catch (e) {
      setError((e as Error).message);
    }
    // As the server has them now, also after a change from elsewhere was refused.
    await api.kanjiCourses().then(setCourses, () => undefined);
    setBusy(false);
  };

  return (
    <section className="stack stack--tight" aria-label="Kanji lessons">
      <h2>Kanji lessons</h2>
      {lessons.length === 0 ? (
        <p className="muted small">Not in a lesson yet.</p>
      ) : (
        <ul className="plain-list" data-testid="kanji-lessons-of">
          {lessons.map((l) => (
            <li key={l.id}>
              {l.courseName} ·{' '}
              <a href={lessonHref(l.id)}>{lessonHeading(l)}</a>
            </li>
          ))}
        </ul>
      )}
      {open.length > 0 && (
        <div className="add-row">
          <select aria-label={`Add ${literal} to a lesson`} value={into} onChange={(e) => setInto(e.target.value === '' ? '' : Number(e.target.value))}>
            <option value="">Add to a lesson…</option>
            {open.map(({ course, lesson }) => (
              <option key={lesson.id} value={lesson.id}>
                {lessonTitle({ courseName: course.name, ...lesson })}
              </option>
            ))}
          </select>
          <button type="button" className="button" disabled={into === '' || busy} onClick={add}>
            Add
          </button>
        </div>
      )}
      {error && <Notice kind="error">{error}</Notice>}
    </section>
  );
}

/**
 * The kanji in review (phase 3 of the kanji learning path): which readings
 * are asked, those your lesson words use unless you switch one on or off
 * here (Mikita, 8 Dec), and when each side comes back.
 */
function KanjiInReview({ kanji, review, onChange }: { kanji: KanjiEntry; review: KanjiReviewInfo; onChange: (review: KanjiReviewInfo) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const asked = new Set([...review.readings.on, ...review.readings.kun]);
  const toggle = async (reading: string) => {
    const want = !asked.has(reading);
    setBusy(true);
    setError(null);
    try {
      // Back to following the words when they'd ask the same.
      onChange(await api.setKanjiReading(kanji.literal, reading, want === review.used.includes(reading) ? null : want));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };
  const why = (r: string) => (r in review.byHand ? (review.byHand[r] ? 'on by hand' : 'off by hand') : review.used.includes(r) ? 'your words' : null);
  const row = (label: string, readings: string[]) =>
    readings.length > 0 && (
      <div className="stack stack--tight">
        <span className="kanji-facts__label">{label}</span>
        <ul className="kanji-readings-asked">
          {readings.map((r) => (
            <li key={r}>
              <label>
                <input type="checkbox" checked={asked.has(r)} disabled={busy} onChange={() => toggle(r)} />
                <span lang="ja">{r}</span>
                {why(r) && <span className="muted small">({why(r)})</span>}
              </label>
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <section className="card stack stack--tight" aria-label="In review" data-testid="kanji-in-review">
      <h2>In review</h2>
      <p className="muted small">
        {review.introduced
          ? review.cards.map((c) => `${VECTOR_LABELS[c.vector]}: ${c.state === 0 || !c.due ? 'new' : `next ${shortDate(new Date(c.due))}`}`).join(' · ')
          : 'Not introduced yet: it starts review the day after its batch is learned.'}
      </p>
      <p className="small">Readings asked: the ones your lesson words use. Tick or untick one to decide yourself.</p>
      {row('Kun', kanji.kun)}
      {row('On', kanji.on)}
      {error && <Notice kind="error">{error}</Notice>}
    </section>
  );
}
