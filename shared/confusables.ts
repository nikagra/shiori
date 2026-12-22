import { toHiragana } from 'wanakana';
import { isKanjiCharacter, readingParts, type Ruby } from './furigana';
import { usedReadings } from './kanjiCourse';
import type { KanjiEntry } from './kanjiEntry';

// What the class test offers as wrong kanji (Mikita's N4 test, 17 Dec: most
// misses were real kanji picked by a shared reading or meaning, or another
// real word): kanji that read or mean the same, and words of yours that
// share a kanji. Shapes drawn alike are similarKanji (kanjiTest.ts).
// Both finders index what they search once: the server asks them about
// hundreds of kanji and words in one request.

/** Another kanji that shares a reading, with the readings of its own that do (as KANJIDIC writes them). */
export interface SameReading {
  literal: string;
  readings: string[];
}

export interface Alike {
  sameReading: SameReading[];
  sameMeaning: string[];
}

type Entry = Pick<KanjiEntry, 'literal' | 'on' | 'kun' | 'meanings'>;

const stemOf = (reading: string) => toHiragana(reading.replace(/-/g, '').split('.')[0]);
const okuriganaOf = (reading: string) => toHiragana(reading.replace(/-/g, '').split('.')[1] ?? '');
/** KANJIDIC writes on readings in katakana. */
const isOn = (reading: string) => /^-?[ァ-ヶ]/.test(reading);

/** A meaning as compared between kanji. */
const sense = (meaning: string) => meaning.toLowerCase().trim();
/** The meanings compared: a kanji's first few, the ones it's known by. */
const senses = (k: Entry) => k.meanings.slice(0, 3).map(sense);

/** The values filed under each key, in the order added. */
function index<T>(pairs: Iterable<[string, T]>): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const [key, value] of pairs) {
    const list = out.get(key);
    if (list) list.push(value);
    else out.set(key, [value]);
  }
  return out;
}

/** For each kanji asked about, the kanji of `pool` that read the same, and those that mean the same (場, 所: place). */
export function alikeFinder(pool: readonly Entry[]): (target: Entry) => Alike {
  const byStem = index(pool.flatMap((k) => [...k.on, ...k.kun].map((r): [string, [string, string]] => [stemOf(r), [k.literal, r]])));
  const bySense = index(pool.flatMap((k) => senses(k).map((m): [string, string] => [m, k.literal])));
  return (target) => {
    const readers = index([...new Set([...target.on, ...target.kun].map(stemOf))].flatMap((s) => byStem.get(s) ?? []).filter(([literal]) => literal !== target.literal));
    return {
      sameReading: [...readers].map(([literal, readings]) => ({ literal, readings })),
      sameMeaning: [...new Set(senses(target).flatMap((m) => bySense.get(m) ?? []))].filter((literal) => literal !== target.literal),
    };
  };
}

interface Spelling {
  kanji: string;
  kana: string;
  coreMeaning: string;
}

/** Most other words offered for one. */
const NEIGHBOURS = 4;

/**
 * For a word, other words of yours that could be taken for it (自動車 for
 * 自転車, 料理 for 理科): as long, sharing a kanji, with their kana where
 * this word has it (okurigana: nothing that gives itself away). The most
 * alike first.
 */
export function neighbourFinder(words: readonly Spelling[]): (word: Spelling) => string[] {
  const byKanji = index(words.flatMap((w) => [...new Set([...w.kanji].filter(isKanjiCharacter))].map((c): [string, Spelling] => [c, w])));
  return (word) => {
    const chars = [...word.kanji];
    const kanji = new Set(chars.filter(isKanjiCharacter));
    const found = new Map<string, number>();
    for (const other of [...kanji].flatMap((c) => byKanji.get(c) ?? [])) {
      const theirs = [...other.kanji];
      if (other.kanji === word.kanji || theirs.length !== chars.length) continue;
      // The same word written another way isn't a wrong answer.
      if (other.kana === word.kana && other.coreMeaning === word.coreMeaning) continue;
      if (!chars.every((c, i) => c === theirs[i] || (isKanjiCharacter(c) && isKanjiCharacter(theirs[i])))) continue;
      found.set(other.kanji, theirs.filter((c) => kanji.has(c)).length);
    }
    return [...found].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, NEIGHBOURS).map(([w]) => w);
  };
}

/**
 * The kanji of `others` that read as this word reads `target` (会う: 合, by
 * あ.う; not 開, by あ.く). Which reading that is comes from the readings
 * review asks (usedReadings), and only where the word's reading splits at
 * the kanji: in a compound without furigana it can't be told (し in しゃ
 * isn't 自).
 */
export function readingSwaps(
  word: { kanji: string; kana: string; furigana: Ruby[] | null },
  target: { literal: string; readings: readonly string[] },
  others: readonly SameReading[],
): string[] {
  const parts = readingParts(word.kanji, word.kana, word.furigana);
  if (!parts.some((p) => p.text === target.literal && p.reading !== undefined)) return [];
  const furigana = parts.map(({ text, reading }): Ruby => (reading === undefined ? [text] : [text, reading]));
  const entry = { literal: target.literal, on: target.readings.filter(isOn), kun: target.readings.filter((r) => !isOn(r)) };
  const used = usedReadings(entry, [{ ...word, furigana }]);
  // On with on and kun with kun; a kun reading also with a noun that is the stem alone (明るい: 赤, あか).
  const matches = (mine: string, theirs: string) =>
    isOn(mine) === isOn(theirs) && stemOf(mine) === stemOf(theirs) && (okuriganaOf(mine) === okuriganaOf(theirs) || okuriganaOf(theirs) === '');
  return others.filter((o) => o.readings.some((r) => used.some((u) => matches(u, r)))).map((o) => o.literal);
}

/**
 * The word with its okurigana cut in the wrong place (Mikita's test, 17 Dec:
 * 住たい): a kana of the kanji's reading written out after it (明かるい), or
 * the first kana of the okurigana left to the kanji (明い). Some of these are
 * accepted spellings (行なう), which only the dictionary knows.
 */
export function okuriganaVariants(word: { kanji: string; kana: string; furigana: Ruby[] | null }): string[] {
  const parts = readingParts(word.kanji, word.kana, word.furigana);
  return parts.flatMap((p, i) => {
    const after = parts[i + 1];
    if (p.reading === undefined || [...p.text].length !== 1 || after === undefined || after.reading !== undefined) return [];
    // A closing な or する isn't okurigana (好きな, 愛する): 好な would give itself away.
    const okurigana = i + 2 === parts.length ? after.text.replace(/(な|する)$/, '') : after.text;
    if (!/^[ぁ-ん]+$/.test(okurigana)) return [];
    const read = toHiragana(p.reading);
    const cut = [...(read.length > 1 ? [read.slice(-1) + after.text] : []), ...(okurigana.length > 1 ? [after.text.slice(1)] : [])];
    return cut.map((c) => parts.map((q, j) => (j === i + 1 ? c : q.text)).join(''));
  });
}
