import { Fragment, useEffect, useState } from 'react';
import { api } from '../api';
import { kanjiHref } from '../nav';
import { isKanji, kanjiCharacters, readingParts, type Ruby } from '../../shared/furigana';
import { KANJI_PER_LOOKUP, readingsIn, type KanjiEntry } from '../../shared/kanjiEntry';

// The kanji a word is written with, each with its first meanings and
// readings, as jisho shows them beside a word. A tap opens the kanji's page
// (Mikita, 2 Dec), in the dictionary sheet over a review or a test, which
// waits underneath (Mikita, 26 Dec); `linked` off shows the rows without links.

/** Kanji entries already fetched, so a word seen again shows its kanji at once. */
const known = new Map<string, KanjiEntry | null>();

/** Kanji entries fetched some other way (by reading), so a strip of them shows at once. */
export function rememberKanji(entries: KanjiEntry[]) {
  for (const e of entries) known.set(e.literal, e);
}

/** The kanji entries for the kanji in `text` (each null while the kanji aren't loaded). */
export function useKanji(text: string | null): { literal: string; entry: KanjiEntry | null }[] {
  const chars = kanjiCharacters(text ?? '').join('');
  const [, setLoaded] = useState(0);
  useEffect(() => {
    const missing = [...chars].filter((c) => !known.has(c));
    if (missing.length === 0) return;
    let live = true;
    // In batches the server answers whole, so a kanji it wasn't asked about isn't taken as missing.
    for (let i = 0; i < missing.length; i += KANJI_PER_LOOKUP) {
      const batch = missing.slice(i, i + KANJI_PER_LOOKUP);
      // Only a help: when the lookup fails, the kanji show without their meanings.
      api.kanjiIn(batch.join('')).then(
        (entries) => {
          for (const c of batch) known.set(c, entries.find((e) => e.literal === c) ?? null);
          if (live) setLoaded((n) => n + 1);
        },
        () => undefined,
      );
    }
    return () => {
      live = false;
    };
  }, [chars]);
  return [...chars].map((literal) => ({ literal, entry: known.get(literal) ?? null }));
}

/** "posture, stance, appearance": a kanji's first meanings. */
export const kanjiMeanings = (k: KanjiEntry, max = 3) => k.meanings.slice(0, max).join(', ');

export function KanjiStrip({
  text,
  linked = true,
  label = 'Kanji',
  reading,
  notes,
  marked,
  noReadings,
}: {
  /** A word's written form, or any text: its kanji are shown, each once. */
  text: string | null;
  /** The word's reading (and the dictionary's per kanji), so each kanji's reading in it comes first. */
  reading?: { kana: string; furigana?: Ruby[] | null };
  /** Whether each kanji opens its page. */
  linked?: boolean;
  label?: string;
  /** A word or two beside a kanji ("Test L3"). */
  notes?: Record<string, string>;
  /** Kanji to set apart (the ones a question asks about). */
  marked?: readonly string[];
  /** Kanji shown without their readings (one whose readings a question still asks). */
  noReadings?: readonly string[];
}) {
  const kanji = useKanji(text);
  if (kanji.length === 0) return null;
  // The reading over each kanji in the word (over its run of kanji where it can't be split).
  const over = new Map<string, string>();
  if (text && reading) {
    for (const part of readingParts(text, reading.kana, reading.furigana)) {
      if (part.reading !== undefined) for (const c of part.text) if (isKanji(c) && !over.has(c)) over.set(c, part.reading);
    }
  }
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
                  {!noReadings?.includes(literal) && (
                    <span className="kanji-strip__readings" lang="ja">
                      {readingsIn(entry, over.get(literal))
                        .slice(0, 4)
                        .map((r, i) => (
                          <Fragment key={r.reading}>
                            {i > 0 && '、'}
                            {r.used ? <strong className="kanji-strip__used">{r.reading}</strong> : r.reading}
                          </Fragment>
                        ))}
                    </span>
                  )}
                </span>
              )}
              {notes?.[literal] && <span className="kanji-strip__note">{notes[literal]}</span>}
            </>
          );
          const className = `kanji-strip__item${marked?.includes(literal) ? ' is-marked' : ''}`;
          return (
            <li key={literal}>
              {linked ? (
                <a className={className} href={kanjiHref(literal)} aria-label={`Kanji ${literal}${entry ? `: ${kanjiMeanings(entry)}` : ''}`}>
                  {body}
                </a>
              ) : (
                <span className={className}>{body}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
