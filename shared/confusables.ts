import { toHiragana } from 'wanakana';
import { isKanjiCharacter, readingParts, type Ruby } from './furigana';
import type { KanjiEntry } from './kanjiEntry';
import { kunParts } from './kanjiReview';

// What the class test offers as wrong kanji (Mikita's N4 test, 17 Dec: most
// misses were real kanji picked by a shared reading or meaning, or another
// real word): kanji that read or mean the same, and words of yours that
// share a kanji. Shapes drawn alike are similarKanji (kanjiTest.ts).

/** Another kanji that shares a reading, with the readings of its own that do (as KANJIDIC writes them). */
export interface SameReading {
  literal: string;
  readings: string[];
}

type Readings = Pick<KanjiEntry, 'literal' | 'on' | 'kun'>;

/** A reading as compared between kanji: an on reading in hiragana, a kun reading's stem. */
const stemOf = (reading: string) => toHiragana(kunParts(reading).stem);

export function sameReadingKanji(target: Readings, pool: readonly Readings[]): SameReading[] {
  const mine = new Set([...target.on, ...target.kun].map(stemOf));
  return pool.flatMap((k) => {
    if (k.literal === target.literal) return [];
    const readings = [...k.on, ...k.kun].filter((r) => mine.has(stemOf(r)));
    return readings.length ? [{ literal: k.literal, readings }] : [];
  });
}

/** A meaning as compared between kanji. */
const sense = (meaning: string) => meaning.toLowerCase().trim();

/** Kanji with one of the target's first meanings among their own (場, 所: place). */
export function sameMeaningKanji(target: Pick<KanjiEntry, 'literal' | 'meanings'>, pool: readonly Pick<KanjiEntry, 'literal' | 'meanings'>[]): string[] {
  const mine = new Set(target.meanings.slice(0, 3).map(sense));
  return pool.filter((k) => k.literal !== target.literal && k.meanings.slice(0, 3).some((m) => mine.has(sense(m)))).map((k) => k.literal);
}

interface Spelling {
  kanji: string;
  kana: string;
  coreMeaning: string;
}

/** Most other words offered for one. */
const NEIGHBOURS = 4;

/**
 * Other words of yours that could be taken for this one (自動車 for 自転車,
 * 料理 for 理科): as long, sharing a kanji, with their kana where this word
 * has it (okurigana: nothing that gives itself away). The most alike first.
 */
export function neighbourWords(word: Spelling, words: readonly Spelling[]): string[] {
  const chars = [...word.kanji];
  const kanji = new Set(chars.filter(isKanjiCharacter));
  const found = new Map<string, number>();
  for (const other of words) {
    const theirs = [...other.kanji];
    if (other.kanji === word.kanji || theirs.length !== chars.length) continue;
    // The same word written another way isn't a wrong answer.
    if (other.kana === word.kana && other.coreMeaning === word.coreMeaning) continue;
    if (!chars.every((c, i) => c === theirs[i] || (isKanjiCharacter(c) && isKanjiCharacter(theirs[i])))) continue;
    const shared = theirs.filter((c) => kanji.has(c)).length;
    if (shared) found.set(other.kanji, shared);
  }
  return [...found].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, NEIGHBOURS).map(([w]) => w);
}

/** The kanji of `others` that read as this word reads `target` (会う: 合, by あ.う; not 開, by あ.く). */
export function readingSwaps(word: { kanji: string; kana: string; furigana: Ruby[] | null }, target: string, others: readonly SameReading[]): string[] {
  const parts = readingParts(word.kanji, word.kana, word.furigana);
  const at = parts.findIndex((p) => p.text.includes(target));
  const read = parts[at]?.text === target ? parts[at].reading : undefined;
  const after = word.kanji.slice(word.kanji.indexOf(target) + target.length);
  return others
    .filter((o) =>
      o.readings.some((r) => {
        const { okurigana } = kunParts(r);
        // A reading shared by a whole run (明日) can't be checked kanji by kanji: the kana holding it is enough.
        if (read === undefined) return word.kana.includes(stemOf(r));
        return stemOf(r) === toHiragana(read) && (!okurigana || after.startsWith(okurigana));
      }),
    )
    .map((o) => o.literal);
}
