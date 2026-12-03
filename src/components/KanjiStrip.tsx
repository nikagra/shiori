import { useEffect, useState } from 'react';
import { api } from '../api';
import { kanjiHref } from '../nav';
import { uniqueKanji } from '../../shared/furigana';
import type { KanjiEntry } from '../../shared/kanjiEntry';

// The kanji a word is written with, each with its first meanings and
// readings, as jisho shows them beside a word. A tap opens the kanji's page
// (Mikita, 2 Dec); where leaving would lose something (in the middle of a
// review), the same rows show without links.

/** Kanji entries already fetched, so a word seen again shows its kanji at once. */
const known = new Map<string, KanjiEntry | null>();

/** The kanji entries for the kanji in `text` (each null while the kanji aren't loaded). */
export function useKanji(text: string | null): { literal: string; entry: KanjiEntry | null }[] {
  const chars = uniqueKanji(text ?? '');
  const [, setLoaded] = useState(0);
  useEffect(() => {
    const missing = [...chars].filter((c) => !known.has(c));
    if (missing.length === 0) return;
    let live = true;
    // Only a help: when the lookup fails, the kanji show without their meanings.
    api.kanjiIn(missing.join('')).then(
      (entries) => {
        for (const c of missing) known.set(c, entries.find((e) => e.literal === c) ?? null);
        if (live) setLoaded((n) => n + 1);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [chars]);
  return [...chars].map((literal) => ({ literal, entry: known.get(literal) ?? null }));
}

/** "posture, build, pretend": a kanji's first meanings. */
export const kanjiMeanings = (k: KanjiEntry, max = 3) => k.meanings.slice(0, max).join(', ');

export function KanjiStrip({
  text,
  linked = true,
  label = 'Kanji',
}: {
  /** A word's written form, or any text: its kanji are shown, each once. */
  text: string | null;
  /** Whether each kanji opens its page. */
  linked?: boolean;
  label?: string;
}) {
  const kanji = useKanji(text);
  if (kanji.length === 0) return null;
  return (
    <section className="kanji-strip" aria-label={label} data-testid="kanji-strip">
      <ul className="kanji-strip__list">
        {kanji.map(({ literal, entry }) => {
          const body = (
            <>
              <span className="kanji-strip__char" lang="ja">
                {literal}
              </span>
              {entry && (
                <span className="kanji-strip__text">
                  <span className="kanji-strip__meaning">{kanjiMeanings(entry)}</span>
                  <span className="kanji-strip__readings" lang="ja">
                    {[...entry.kun, ...entry.on].slice(0, 4).join('、')}
                  </span>
                </span>
              )}
            </>
          );
          return (
            <li key={literal}>
              {linked ? (
                <a className="kanji-strip__item" href={kanjiHref(literal)} aria-label={`Kanji ${literal}${entry ? `: ${kanjiMeanings(entry)}` : ''}`}>
                  {body}
                </a>
              ) : (
                <span className="kanji-strip__item">{body}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
