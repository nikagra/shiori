import { defaultWord, headPair, lookupForm, pairs, type DictEntry } from './dictionary';
import { kanjiCharacters } from './furigana';

// Adding many words at once (Mikita, 17 Dec, after Renshuu's list tool): you
// paste one word per line, each is looked up in the dictionary, and its best
// entry is added unless you pick another. Pure, so the screen and the tests
// share it.

/** Lines looked up in one go: enough for a lesson's or a chapter's words. */
export const MAX_LINES = 100;

/** "1. ", "- ", "・": list markers a pasted list may start its lines with. */
const MARKER = /^(?:[-*・•]|\d+[.)、])\s*/;

/**
 * The words to look up: one per line, trimmed, without list markers, empty
 * lines or repeats (the same word written twice is looked up once). At most
 * MAX_LINES; `more` says how many were left out.
 */
export function wordLines(text: string): { words: string[]; more: number } {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(MARKER, '').trim();
    const key = lookupForm(line).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    words.push(line);
  }
  return { words: words.slice(0, MAX_LINES), more: Math.max(0, words.length - MAX_LINES) };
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
 * written in kana is added in kana, unless you typed its kanji.
 */
export function wordToAdd(entry: DictEntry, line: string): WordToAdd {
  const word = defaultWord(entry, pairForLine(entry, line));
  const typedKanji = word.kanji !== null && kanjiCharacters(line).length > 0;
  return { dictSeq: entry.seq, kanji: word.inKana && !typedKanji ? null : word.kanji, kana: word.kana, coreMeaning: word.coreMeaning };
}

/** The same word: Shiori keeps one word per written form and reading. */
export const sameWord = (a: { kana: string; kanji: string | null }, b: { kana: string; kanji: string | null }) => a.kana === b.kana && a.kanji === b.kanji;

/** `fn` on every item, at most `limit` at a time, results in order. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
