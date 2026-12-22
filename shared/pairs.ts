// Pairs of words learned as one unit (Mikita, 17-19 Dec 2026; migration
// 0014_pairs). A jidoushi/tadoushi pair is always in its order, jidoushi first
// (開く・開ける): there is no rule for which verb is which, so the pair in order
// is what you remember, never one verb alone. The same holds for two
// directions (the giving side first: 貸す・借りる) and for two words that are
// easy to confuse (自転車・自動車). Each side holds its own word, so making a
// pair adds nothing to a list. Pairs are grouped in sets you define, as a
// class defines the pairs its test covers.

export const PAIR_KINDS = ['transitivity', 'direction', 'confusable'] as const;
export type PairKind = (typeof PAIR_KINDS)[number];

export const PAIR_SIDES = ['first', 'second'] as const;
export type PairSide = (typeof PAIR_SIDES)[number];

/** How each kind names its two sides, what the kind is called, and the order it's learned in. */
export const KIND_INFO: Record<PairKind, { name: string; first: string; second: string; order: string }> = {
  transitivity: { name: 'Jidoushi and tadoushi', first: 'Jidoushi', second: 'Tadoushi', order: 'Jidoushi first, then tadoushi.' },
  direction: { name: 'Two directions', first: 'Giving', second: 'Getting', order: 'The giving side first, then the getting side.' },
  confusable: { name: 'Easy to confuse', first: 'One word', second: 'The other word', order: 'Two words to keep apart, in the order you choose.' },
};

/** Longest set name, meaning, hint or hook. */
export const MAX_PAIR_TEXT = 200;
/** Longest spelling, kana or answer. */
export const MAX_PAIR_WORD = 40;
/** Longest sentence. */
export const MAX_SENTENCE = 200;
/** At most this many sentences per side. */
export const MAX_SENTENCES = 10;
/** Where the verb goes in a sentence. */
export const BLANK = '＿＿';

/** One side of a pair: its own word. */
export interface PairWord {
  kanji: string | null;
  kana: string;
  /** Its JMdict entry, or null. */
  seq: number | null;
  meaning: string;
}

export interface PairSentence {
  side: PairSide;
  /** The sentence, with ＿＿ where the verb goes. */
  sentence: string;
  /** An English hint for the form wanted ("decided"), or null. */
  hint: string | null;
  /** The verb in that form (決めた). */
  answer: string;
}

export interface Pair {
  id: number;
  kind: PairKind;
  first: PairWord;
  second: PairWord;
  hook: string | null;
  sentences: PairSentence[];
  /** The sets it is in, by id. */
  sets: number[];
  /** Learned in its group (or marked known): in review from the next day (shared/pairReview.ts). */
  introduced: boolean;
}

/** A pair as you send it to make or change one. */
export type PairInput = Omit<Pair, 'id' | 'introduced'>;

export interface PairSetSummary {
  id: number;
  name: string;
  count: number;
}

export interface PairSetDetail extends PairSetSummary {
  pairs: Pair[];
}

/** A pair a word or entry is in, as a word's editor and the dictionary show it. */
export interface PairRef {
  id: number;
  kind: PairKind;
  /** The pair in its order: 開く・開ける. */
  text: string;
  /** Which side the word is. */
  side: PairSide;
}

/** A side as it is written: its kanji, or its kana when it has none. */
export const written = (w: Pick<PairWord, 'kanji' | 'kana'>) => w.kanji ?? w.kana;

/** The pair in its order, as one item: 開く・開ける. */
export const pairText = (p: Pick<Pair, 'first' | 'second'>) => `${written(p.first)}・${written(p.second)}`;

/** Its kana in order: あく・あける. */
export const pairKana = (p: Pick<Pair, 'first' | 'second'>) => `${p.first.kana}・${p.second.kana}`;

/** Its meanings in order: "to open ・ to open (something)". */
export const pairMeaning = (p: Pick<Pair, 'first' | 'second'>) => `${p.first.meaning} ・ ${p.second.meaning}`;

/** Whether two sides are the same word: the same entry, or the same spelling and kana when either has none. */
export function sameWord(a: PairWord, b: PairWord) {
  if (a.seq !== null && b.seq !== null) return a.seq === b.seq && a.kana === b.kana;
  return a.kana === b.kana && (a.kanji ?? '') === (b.kanji ?? '');
}

/** The sentences of one side, in order. */
export const sentencesOf = (p: Pick<Pair, 'sentences'>, side: PairSide) => p.sentences.filter((s) => s.side === side);
