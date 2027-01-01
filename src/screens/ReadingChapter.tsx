import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useOnSheetClosed } from '../components/DictSheet';
import { useNamedList, WordChips } from '../components/FileWords';
import { BackLink, Notice, RubyText } from '../components/ui';
import { hashFor, navigate, replaceHash } from '../nav';
import { chapterName, forLater, notePoint, READING_KINDS, type BubbleShown, type Chapter, type GrammarNote } from '../../shared/reading';
import { grammarHref } from '../components/Grammar';

// A chapter to read (#/reading/3?page=2; shared/reading.ts), beside your own
// copy: a page at a time, its bubbles in reading order, each with furigana
// over kanji you don't know yet, its words (a tap opens the dictionary sheet,
// to add one to Manga or Books), its grammar with the JLPT level, N3 and up
// put away for later, and its translation behind a button, to open once
// you've tried (Mikita, 29 Dec).

export function ReadingChapter({ id, page: asked }: { id: number; page: number | null }) {
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<number | null>(null);
  /** Counts loads, so the list for new words is looked up again with each (it may have been archived meanwhile). */
  const [version, setVersion] = useState(0);

  const load = useCallback(() => {
    api.readingChapter(id).then(
      (c) => {
        setError(null);
        setChapter(c);
        // The page asked for in the address, else the one you were on; within the chapter, should a newer file have made it shorter.
        setPage((p) => Math.min(Math.max(0, p ?? (asked ?? c.at + 1) - 1), c.pageList.length - 1));
        setVersion((v) => v + 1);
      },
      (e: Error) => setError(e.message),
    );
  }, [id, asked]);
  useEffect(load, [load]);
  // A word added in the sheet shows as yours once it closes.
  useOnSheetClosed(load);

  const list = useNamedList(
    chapter ? READING_KINDS[chapter.kind] : '',
    !!chapter?.pageList.some((p) => p.bubbles.some((b) => b.words.some((w) => !w.mine))),
    version,
  );

  // Page saves go out one at a time, in order, so a slow one can't land after a later one (or after "Chapter done").
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const [saveError, setSaveError] = useState<string | null>(null);
  const save = useCallback(
    (to: number, done = false) => {
      const run = saving.current.then(() => api.setReadingPage(id, to, done));
      saving.current = run.catch(() => undefined);
      return run.then(
        () => setSaveError(null),
        (e: Error) => {
          setSaveError(e.message);
          throw e;
        },
      );
    },
    [id],
  );
  // The address follows the page, so a reload or Back stays on it; Shiori keeps it as where you are.
  useEffect(() => {
    if (page === null) return;
    replaceHash(hashFor(`reading/${id}`, { page: page + 1 }));
    save(page).catch(() => undefined);
  }, [id, page, save]);

  if (error) return <Notice kind="error">Could not load: {error}</Notice>;
  if (!chapter || page === null) return <p className="muted">Loading…</p>;

  const shown = chapter.pageList[page];
  const last = page === chapter.pageList.length - 1;
  const go = (to: number) => {
    setPage(to);
    window.scrollTo(0, 0);
  };

  return (
    <div className="stack">
      <BackLink href="#/reading">Reading</BackLink>
      <div className="stack stack--tight">
        <h1>{chapterName(chapter)}</h1>
        <p className="muted small" data-testid="reading-page">
          {shown.label ? `Page ${shown.label} · ` : ''}
          {page + 1} of {chapter.pageList.length}
        </p>
      </div>
      {shown.bubbles.length === 0 && (
        <Notice>
          <p>No text on this page.</p>
        </Notice>
      )}
      <ol className="plain-list stack" key={page}>
        {shown.bubbles.map((b, i) => (
          <Bubble key={i} bubble={b} list={list} />
        ))}
      </ol>
      {saveError && <Notice kind="error">Could not keep your page: {saveError}</Notice>}
      <div className="reading-nav">
        <button type="button" className="button" disabled={page === 0} onClick={() => go(page - 1)} data-testid="reading-previous">
          ‹ Previous page
        </button>
        {last ? (
          <button
            type="button"
            className="button button--primary"
            onClick={() =>
              save(page, true).then(
                () => navigate('#/reading'),
                () => undefined,
              )
            }
            data-testid="reading-finish"
          >
            Chapter done
          </button>
        ) : (
          <button type="button" className="button button--primary" onClick={() => go(page + 1)} data-testid="reading-next">
            Next page ›
          </button>
        )}
      </div>
    </div>
  );
}

function Bubble({ bubble, list }: { bubble: BubbleShown; list: number | null }) {
  const [open, setOpen] = useState(false);
  const now = bubble.grammar.filter((g) => !forLater(g.level));
  const later = bubble.grammar.filter((g) => forLater(g.level));
  return (
    <li className="card stack stack--tight" data-testid="reading-bubble">
      <p className="reading-text" lang="ja">
        <RubyText text={bubble.text} />
      </p>
      {bubble.words.length > 0 && <WordChips words={bubble.words} list={list} testId="reading-word" />}
      {now.length > 0 && <GrammarList notes={now} />}
      {later.length > 0 && (
        <details className="reading-later" data-testid="reading-later">
          <summary className="muted small">For later: {[...new Set(later.map((g) => g.level))].join(', ')} grammar</summary>
          <GrammarList notes={later} />
        </details>
      )}
      {open ? (
        <p className="reading-translation" data-testid="reading-translation">
          {bubble.translation}
        </p>
      ) : (
        <button type="button" className="link-button" onClick={() => setOpen(true)} data-testid="reading-show-translation">
          Show translation
        </button>
      )}
    </li>
  );
}

function GrammarList({ notes }: { notes: GrammarNote[] }) {
  return (
    <ul className="plain-list stack stack--tight reading-grammar">
      {notes.map((g, i) => {
        // A point on the grammar map opens in the sheet, over the page you're reading.
        const point = notePoint(g);
        return (
          <li key={i} data-testid="reading-grammar">
            {point ? (
              <a lang="ja" className="reading-grammar__pattern" href={grammarHref(point.id)} data-testid="reading-grammar-link">
                {g.pattern}
              </a>
            ) : (
              <span lang="ja" className="reading-grammar__pattern">
                {g.pattern}
              </span>
            )}
            {g.level && (
              <>
                {' '}
                <span className="badge">{g.level}</span>
              </>
            )}
            <br />
            <span className="small">{g.note}</span>
          </li>
        );
      })}
    </ul>
  );
}
