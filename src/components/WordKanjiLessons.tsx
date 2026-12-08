import { useEffect, useState } from 'react';
import { api, type WordLessons } from '../api';
import { lessonHref } from '../nav';
import { lessonName, type LessonRef } from '../../shared/kanjiCourse';

/**
 * A word's kanji lessons, in its editor (Mikita, 8 Dec: "word view → kanji
 * lesson drop down"): for each course whose kanji the word is written with,
 * the lesson it's linked to, or none. Only lessons whose kanji it uses are
 * offered. Nothing shows for a word with none of any course's kanji.
 */
export function WordKanjiLessons({ wordId, kanji, onError }: { wordId: number; kanji: string | null; onError: (message: string) => void }) {
  const [data, setData] = useState<WordLessons | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setData(null);
    if (!kanji) return;
    api.wordLessons(wordId).then(
      (d) => live && setData(d),
      (e: Error) => live && onError(e.message),
    );
    return () => {
      live = false;
    };
    // The kanji change when the word is saved with a new spelling: its options do too.
  }, [wordId, kanji]);

  if (!data) return null;
  // A lesson it's linked to that no longer fits (its kanji changed) still shows, so you see it.
  const courses = new Map<number, { name: string; lessons: LessonRef[] }>();
  for (const l of [...data.options, ...data.linked.filter((x) => !data.options.some((o) => o.id === x.id))]) {
    const c = courses.get(l.courseId) ?? { name: l.courseName, lessons: [] };
    c.lessons.push(l);
    courses.set(l.courseId, c);
  }
  if (courses.size === 0) return null;

  const choose = async (courseId: number, lessonId: number | null) => {
    const keep = data.linked.filter((l) => l.courseId !== courseId && data.options.some((o) => o.id === l.id)).map((l) => l.id);
    setBusy(true);
    try {
      setData(await api.setWordLessons(wordId, lessonId === null ? keep : [...keep, lessonId]));
    } catch (e) {
      onError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <div className="stack stack--tight" data-testid="word-kanji-lessons">
      {[...courses].map(([courseId, c]) => {
        const linked = data.linked.find((l) => l.courseId === courseId) ?? null;
        return (
          <div key={courseId} className="stack stack--tight">
            <label className="row row--between">
              <span>Kanji lesson{courses.size > 1 ? ` in ${c.name}` : ''}</span>
              <select
                className="select--auto"
                aria-label={`Kanji lesson in ${c.name}`}
                value={linked?.id ?? ''}
                disabled={busy}
                onChange={(e) => choose(courseId, e.target.value === '' ? null : Number(e.target.value))}
              >
                <option value="">None</option>
                {c.lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {lessonName(l.label)} {l.title}
                  </option>
                ))}
              </select>
            </label>
            {linked && (
              <p className="muted small">
                {courses.size > 1 ? '' : `${c.name} · `}
                <a href={lessonHref(linked.id)}>
                  {lessonName(linked.label)} {linked.title}
                </a>
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
