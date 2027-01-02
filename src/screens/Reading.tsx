import { useEffect, useState } from 'react';
import { api } from '../api';
import { AddFromFile, addedSaying } from '../components/AddFromFile';
import { DangerButton, Notice, plural } from '../components/ui';
import { hashFor } from '../nav';
import { NewsCard } from '../components/News';
import { chapterName, parseReadingFile, type ChapterSummary } from '../../shared/reading';

// The Reading tab (#/reading; shared/reading.ts): the chapters you're reading
// beside your own copy, by work, the one under way on top, easy news from
// NHK (components/News.tsx), and adding chapters from a file prepared from
// photos of their pages.

export const chapterHref = (id: number) => hashFor(`reading/${id}`);

/** Where a chapter is: not started, a page of so many, or read. */
const whereIn = (c: ChapterSummary) => (c.finishedAt ? 'Read' : c.at > 0 ? `Page ${c.at + 1} of ${c.pages}` : plural(c.pages, 'page'));

export function Reading() {
  const [chapters, setChapters] = useState<ChapterSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => api.readingChapters().then(setChapters, (e: Error) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);

  if (error) return <Notice kind="error">Could not load: {error}</Notice>;
  if (!chapters) return <p className="muted">Loading…</p>;

  const works = [...new Set(chapters.map((c) => c.work))];
  // The chapter under way, else the first one not read yet.
  const next = chapters.find((c) => !c.finishedAt && c.at > 0) ?? chapters.find((c) => !c.finishedAt);

  return (
    <div className="stack">
      <h1>Reading</h1>
      <p className="muted small">Read your own copy with Shiori beside it: each page’s bubbles in order, their words and grammar, and a translation once you’ve tried.</p>
      {next && (
        <section className="card stack stack--tight" aria-label="Continue reading">
          <h2>{next.at > 0 ? 'Continue reading' : 'Start reading'}</h2>
          <p lang="en">
            {chapterName(next)}
            <br />
            <span className="muted small">{whereIn(next)}</span>
          </p>
          <a className="button button--primary" href={chapterHref(next.id)} data-testid="reading-continue">
            {next.at > 0 ? `Go on from page ${next.at + 1}` : 'Start'}
          </a>
        </section>
      )}
      <NewsCard />
      {chapters.length === 0 && (
        <Notice>
          <p data-testid="reading-empty">No chapters yet. Add a file prepared from photos of a chapter’s pages below.</p>
        </Notice>
      )}
      {works.map((work) => (
        <section key={work} className="card stack stack--tight" aria-label={work}>
          <h2>{work}</h2>
          <ul className="plain-list stack stack--tight">
            {chapters
              .filter((c) => c.work === work)
              .map((c) => (
                <ChapterRow key={c.id} chapter={c} onDeleted={load} />
              ))}
          </ul>
        </section>
      ))}
      <AddFromFile
        title="Add chapters"
        label="Chapter file"
        testId="reading"
        parse={(text) => {
          const { chapters, problems } = parseReadingFile(text);
          return { items: chapters, problems };
        }}
        send={async (items) => {
          const r = await api.saveReadingChapters(items);
          void load();
          return addedSaying(r, (n) => plural(n, 'chapter'));
        }}
      >
        A JSON file with a chapter’s pages and their bubbles: the text with its readings, the words, grammar and a translation. Adding a chapter again updates it and keeps the page you’re on.
      </AddFromFile>
    </div>
  );
}

function ChapterRow({ chapter, onDeleted }: { chapter: ChapterSummary; onDeleted: () => void }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="stack stack--tight" data-testid="reading-chapter">
      <span>
        <a href={chapterHref(chapter.id)}>{chapterName(chapter, false)}</a>
        <br />
        <span className="muted small">{whereIn(chapter)}</span>
      </span>
      <span>
        <DangerButton confirm={`Delete “${chapterName(chapter)}”?`} onConfirm={() => api.deleteReadingChapter(chapter.id).then(onDeleted, (e: Error) => setError(e.message))}>
          Delete chapter
        </DangerButton>
      </span>
      {error && <Notice kind="error">{error}</Notice>}
    </li>
  );
}
