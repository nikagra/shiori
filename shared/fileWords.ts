// Words that come in a file prepared outside Shiori (a listening test, a
// chapter to read): each as the dictionary has it, to add to a list when you
// meet it. Listening and reading check them and tell you have them the same way.

/** A word as the dictionary has it: its written form (kana, for a word written in kana) and reading, and what it means here when the file says. */
export interface FileWord {
  word: string;
  reading: string;
  /** What it means where it's met, in a few English words (reading files). */
  meaning?: string;
}

/** A file's word, and where you have it, when you have it. */
export type FileWordShown = FileWord & {
  /** Your word for it: `listName` is its list (null when it waits in none). */
  mine: { listName: string | null } | null;
};

export const MAX_WORDS = 20;
const MAX_WORD = 30;
export const MAX_WORD_MEANING = 60;

/** A reading: kana, with at least one kana letter (not ー alone). */
const READING = /^(?=.*[ぁ-ゖァ-ヺ])[ぁ-ゖァ-ヺー]+$/u;

/**
 * Whether a word of yours is a file's word: the same reading and spelling,
 * as Shiori tells words apart (a word in kana has no kanji). One you learn
 * in kana only isn't the kanji word: the dictionary entry, opened, says you
 * have it.
 */
export const haveWord = (w: FileWord, mine: { kana: string; kanji: string | null }) => mine.kana === w.reading && (mine.kanji ?? mine.kana) === w.word;

/**
 * A file's words, checked: each once, the reading in kana; with `meanings`,
 * an optional short meaning each. Problems are added to `problems`, named
 * after `where`.
 */
export function checkWords(raw: unknown, where: string, problems: string[], { meanings = false } = {}): FileWord[] {
  if (raw === undefined || raw === null) return [];
  const at = `${where}: words`;
  if (!Array.isArray(raw) || raw.length > MAX_WORDS) {
    problems.push(`${at} must be a list of at most ${MAX_WORDS}`);
    return [];
  }
  const words: FileWord[] = [];
  raw.forEach((w: Record<string, unknown> | null, i) => {
    const word = typeof w?.word === 'string' ? w.word.trim() : '';
    const reading = typeof w?.reading === 'string' ? w.reading.trim() : '';
    const meaning = meanings && typeof w?.meaning === 'string' ? w.meaning.trim().replace(/\s+/g, ' ') : '';
    if (!word || word.length > MAX_WORD) problems.push(`${at}: word ${i + 1} must be 1–${MAX_WORD} characters`);
    else if (!READING.test(reading) || reading.length > MAX_WORD) problems.push(`${at}: word ${i + 1} reading must be kana, at most ${MAX_WORD}`);
    else if (meanings && w?.meaning !== undefined && w.meaning !== null && (typeof w.meaning !== 'string' || meaning.length > MAX_WORD_MEANING))
      problems.push(`${at}: word ${i + 1} meaning must be text, at most ${MAX_WORD_MEANING} characters`);
    else if (words.some((x) => x.word === word && x.reading === reading)) problems.push(`${at}: ${word} is there twice`);
    else words.push(meaning ? { word, reading, meaning } : { word, reading });
  });
  return words;
}
