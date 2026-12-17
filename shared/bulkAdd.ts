import { defaultWord, headPair, lookupForm, pairs, type DictEntry } from './dictionary';
import { kanjiCharacters } from './furigana';

// Adding many words at once (Mikita, 17 Dec, after Renshuu's list tool): you
// paste one word per line, each is looked up in the dictionary, and its best
// entry is added unless you pick another. Pure, so the screen and the tests
// share it.

/** Lines looked up in one go: enough for a lesson's or a chapter's words. */
export const MAX_LINES = 100;

/**
 * "1. ", "- ", "・", "①": list markers a pasted list may start its lines with
 * (full-width ones too, as the line is NFKC-normalised first). A number
 * needs its dot or bracket and no digit after (1.5 stays), a dash its space
 * (-san stays).
 */
const MARKER = /^(?:[-*]\s+|[・•]\s*|\d+[.)、](?!\d)\s*)/;
/** ① to ⑳ and ❶ to ➓, taken off before NFKC would turn them into plain digits. */
const CIRCLED = /^[\u2460-\u2473\u2776-\u2793]\s*/;

/**
 * The words to look up: one per line, trimmed, without list markers, empty
 * lines or repeats (the same text twice is looked up once). At most
 * MAX_LINES; `rest` holds the words left over, for next time.
 */
export function wordLines(text: string): { words: string[]; rest: string[] } {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(CIRCLED, '').normalize('NFKC').trim().replace(MARKER, '').trim();
    const key = lookupForm(line).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    words.push(line);
  }
  return { words: words.slice(0, MAX_LINES), rest: words.slice(MAX_LINES) };
}

/**
 * The spelling to add for what you typed: the written form you typed (a rarer
 * kanji spelling too), else the main form with the reading you typed, else
 * the main form.
 */
export function pairForLine(entry: DictEntry, line: string): [string | null, string] {
  const typed = lookupForm(line);
  const all = pairs(entry);
  const head = headPair(entry);
  return (
    all.find(([k]) => k === typed) ??
    (head[1] === typed ? head : all.find(([k, r]) => r === typed && (k === null || k === head[0])) ?? all.find(([, r]) => r === typed)) ??
    head
  );
}

/** A word as the dictionary adds it (api.addFromDict). */
export interface WordToAdd {
  dictSeq: number;
  kanji: string | null;
  kana: string;
  coreMeaning: string;
}

/**
 * The word to add for a line and the entry picked for it. A word usually
 * written in kana is added in kana, unless the line has kanji in it.
 */
export function wordToAdd(entry: DictEntry, line: string): WordToAdd {
  const word = defaultWord(entry, pairForLine(entry, line));
  const typedKanji = word.kanji !== null && kanjiCharacters(line).length > 0;
  return { dictSeq: entry.seq, kanji: word.inKana && !typedKanji ? null : word.kanji, kana: word.kana, coreMeaning: word.coreMeaning };
}

/** The same word: Shiori keeps one word per written form and reading. */
export const sameWord = (a: { kana: string; kanji: string | null }, b: { kana: string; kanji: string | null }) => a.kana === b.kana && a.kanji === b.kanji;

/** A key for sameWord, to find a word twice in one list of lines. */
export const wordKey = (w: { kana: string; kanji: string | null }) => `${w.kanji ?? ''}|${w.kana}`;

/** `fn` on every item, at most `limit` (at least one) at a time, results in order. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker));
  return out;
}
