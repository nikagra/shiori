import { useEffect, useState } from 'react';
import { api, type WordLessons } from '../api';
import { lessonHref } from '../nav';
import { lessonHeading, type LessonRef } from '../../shared/kanjiCourse';

/**
 * A word's kanji lessons, in its editor (Mikita, 8 Dec: "word view → kanji
 * lesson"): every lesson whose kanji the word is written with, to tick. A
 * word stays in each lesson ticked (Mikita, 9 Dec). Nothing shows for a word
 * with none of any course's kanji.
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
  // A lesson it's linked to that no longer fits (its kanji changed) still shows, to take it out.
  const courses = new Map<number, { name: string; lessons: LessonRef[] }>();
  for (const l of [...data.options, ...data.linked.filter((x) => !data.options.some((o) => o.id === x.id))]) {
    const c = courses.get(l.courseId) ?? { name: l.courseName, lessons: [] };
    c.lessons.push(l);
    courses.set(l.courseId, c);
  }
  if (courses.size === 0) return null;

  const toggle = async (lesson: LessonRef, linked: boolean) => {
    // Ticked at once; the server's answer confirms it, or puts it back.
    const before = data;
    setData({ ...data, linked: linked ? [...data.linked, lesson] : data.linked.filter((x) => x.id !== lesson.id) });
    setBusy(true);
    try {
      setData(await api.setWordLesson(wordId, lesson.id, linked));
    } catch (e) {
      setData(before);
      onError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <fieldset className="plain-fieldset stack stack--tight" data-testid="word-kanji-lessons">
      <legend>Kanji lessons</legend>
      {[...courses].map(([courseId, c]) => (
        <div key={courseId} className="stack stack--tight" role="group" aria-label={`Kanji lessons in ${c.name}`}>
          <span className="small muted">{c.name}</span>
          {c.lessons.map((l) => {
            const linked = data.linked.some((x) => x.id === l.id);
            return (
              <div key={l.id} className="row row--between">
                <label className="toggle">
                  <input type="checkbox" checked={linked} disabled={busy} onChange={() => toggle(l, !linked)} />
                  {lessonHeading(l)}
                </label>
                {linked && (
                  <a className="small" href={lessonHref(l.id)} aria-label={`Open ${lessonHeading(l)}`}>
                    Open
                  </a>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </fieldset>
  );
}
