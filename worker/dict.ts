import { toHiragana, toKatakana } from 'wanakana';
import {
  deinflectedForms,
  dictInfo,
  formsMatch,
  headPair,
  inflectionOf,
  lookupForm,
  matchWord,
  searchDeinflections,
  searchRank,
  readsAs,
  searchSteps,
  type DictEntry,
  type Inflection,
  type Match,
  type WordToMatch,
} from '../shared/dictionary';
import { saveDictInfo, wordsToLookUp } from './wordDict';
import { okuriganaVariants } from '../shared/confusables';
import type { Ruby } from '../shared/furigana';
import { pairs } from '../shared/dictEntry';
import { partCandidates, partInfo, splitParts, type WordPart } from '../shared/wordParts';
import type { KanjiEntry } from '../shared/kanjiEntry';

// Reading the dictionary database (DICT). It holds JMdict and KANJIDIC2, so nothing
// here writes to it; scripts/dict-load.ts fills it.

export interface DictStatus {
  /** The JMdict version loaded, or null while it's empty. */
  version: string | null;
  chunks: number;
  loaded: number;
  /** Every chunk is in: a word with no match really isn't in JMdict. */
  complete: boolean;
}

export async function dictStatus(dict: D1Database): Promise<DictStatus> {
  try {
    const rows = await dict.prepare('SELECT key, value FROM meta').all<{ key: string; value: string }>();
    const meta = new Map(rows.results.map((r) => [r.key, r.value]));
    const chunks = Number(meta.get('chunks') ?? 0);
    // Word chunks only: kanji chunks (loaded:k001, …) don't decide whether a word is in JMdict.
    const loaded = [...meta.keys()].filter((k) => k.startsWith('loaded:') && !k.startsWith('loaded:k')).length;
    return { version: meta.get('version') ?? null, chunks, loaded, complete: chunks > 0 && loaded >= chunks };
  } catch {
    // The dictionary database has no tables yet (its migration hasn't run).
    return { version: null, chunks: 0, loaded: 0, complete: false };
  }
}

/** Entries (as JSON text) whose ids the search index gave, in that order: common words first. */
async function rawEntries(dict: D1Database, match: string, limit: number): Promise<string[]> {
  try {
    const rows = await dict
      .prepare('SELECT data FROM entries WHERE id IN (SELECT rowid FROM entries_fts WHERE entries_fts MATCH ? ORDER BY rowid LIMIT ?) ORDER BY id')
      .bind(match, limit)
      .all<{ data: string }>();
    return rows.results.map((r) => r.data);
  } catch (e) {
    // A query the index can't read (only punctuation, say) finds nothing.
    if (String(e).includes('fts5')) return [];
    throw e;
  }
}

const entriesFor = async (dict: D1Database, match: string, limit: number) => (await rawEntries(dict, match, limit)).map((r) => JSON.parse(r) as DictEntry);

/** How many results each search step looks at before ranking. */
const CANDIDATES = 120;

/**
 * Entries for a search box: kana, romaji, kanji or English, best first. An
 * inflected form finds its dictionary form too (食べた: 食べる), and
 * `inflections` says how.
 */
export async function searchDict(dict: D1Database, query: string, limit = 30): Promise<{ entries: DictEntry[]; inflections: Inflection[] }> {
  const seen = new Map<number, { entry: DictEntry; step: number; order: number; inflection?: Inflection }>();
  const steps = searchSteps(query);
  for (const [step, match] of steps.entries()) {
    for (const entry of await entriesFor(dict, match, CANDIDATES)) {
      if (!seen.has(entry.seq)) seen.set(entry.seq, { entry, step, order: seen.size });
    }
  }
  const found = searchDeinflections(query);
  if (found) {
    for (const entry of await entriesFor(dict, formsMatch(deinflectedForms(found.candidates)), CANDIDATES)) {
      const inflection = inflectionOf(entry, found);
      if (!inflection) continue;
      const known = seen.get(entry.seq);
      if (known) known.inflection = inflection;
      else seen.set(entry.seq, { entry, step: steps.length, order: seen.size, inflection });
    }
  }
  const best = [...seen.values()]
    .map((r) => ({ ...r, rank: searchRank(r.entry, query, r.inflection !== undefined) }))
    .sort((a, b) => a.rank - b.rank || a.step - b.step || a.order - b.order)
    .slice(0, limit);
  return { entries: best.map((r) => r.entry), inflections: best.flatMap((r) => r.inflection ?? []) };
}

export async function entryBySeq(dict: D1Database, seq: number): Promise<DictEntry | null> {
  const [entry] = await entriesFor(dict, `seq : "${seq}"`, 1);
  return entry ?? null;
}

/**
 * Words per lookup query. A reading like かく has about twenty entries, and the
 * query keeps the first 1000 (common words first), so batches stay small.
 */
const WORDS_PER_QUERY = 10;

/** The dictionary entry for each word (null where none fits), in order. */
export async function matchWords(dict: D1Database, words: WordToMatch[]): Promise<(Match | null)[]> {
  const out: (Match | null)[] = [];
  for (let i = 0; i < words.length; i += WORDS_PER_QUERY) {
    const batch = words.slice(i, i + WORDS_PER_QUERY);
    // By written form and by reading, in hiragana and katakana (くらくら is
    // filed as クラクラ): the match itself decides which entry fits.
    const forms = batch.flatMap((w) => {
      const kana = lookupForm(w.kana);
      return [...(w.kanji ? [lookupForm(w.kanji)] : []), kana, toHiragana(kana, { passRomaji: true }), toKatakana(kana, { passRomaji: true })];
    });
    const raw = await rawEntries(dict, formsMatch(forms.filter(Boolean)), 1000);
    // Parsing JSON is most of the CPU time, so only entries that hold the
    // word's reading are parsed, each once.
    const parsed = new Map<string, DictEntry>();
    const parse = (r: string) => parsed.get(r) ?? parsed.set(r, JSON.parse(r) as DictEntry).get(r)!;
    for (const w of batch) {
      const kana = lookupForm(w.kana);
      const texts = [kana, toHiragana(kana, { passRomaji: true }), toKatakana(kana, { passRomaji: true })].map((k) => `"text":${JSON.stringify(k)}`);
      out.push(matchWord(w, raw.filter((r) => texts.some((t) => r.includes(t))).map(parse)));
    }
  }
  return out;
}

/** JMdict tags of a form that doesn't make a spelling right. */
const WRONG_SPELLING = ['sK', 'iK', 'io'];

/** Variant spellings checked per query. */
const SPELLINGS_PER_QUERY = 40;

/**
 * For each word, its spellings with the okurigana cut wrong: the variants no
 * entry with its reading accepts. A form JMdict keeps only so a search finds
 * it (sK), or calls irregular (iK: the kanji, io: the okurigana), isn't
 * accepted: 明い and 集る stay wrong, 終る not. None until the dictionary is
 * all there: a spelling it can't check yet may well be right.
 */
export async function wrongOkurigana(dict: D1Database, words: readonly { kanji: string; kana: string; furigana: Ruby[] | null }[]): Promise<string[][]> {
  if (!(await dictStatus(dict)).complete) return words.map(() => []);
  const variants = words.map(okuriganaVariants);
  const texts = [...new Set(variants.flat())];
  const accepted = new Set<string>();
  const key = (written: string, kana: string) => `${written}|${toHiragana(kana, { passRomaji: true })}`;
  for (let i = 0; i < texts.length; i += SPELLINGS_PER_QUERY) {
    for (const entry of await entriesFor(dict, formsMatch(texts.slice(i, i + SPELLINGS_PER_QUERY)), 500)) {
      const spelled = { ...entry, kanji: entry.kanji.filter((f) => !f.tags?.some((t) => WRONG_SPELLING.includes(t))) };
      for (const [written, kana] of pairs(spelled, true)) if (written) accepted.add(key(written, kana));
    }
  }
  return words.map((w, i) => variants[i].filter((v) => !accepted.has(key(v, w.kana))));
}

/** Words looked up per call, so one request stays well inside the Worker's limits. */
export const LOOKUPS_PER_CALL = 100;

/**
 * Looks up words that have no dictionary entry yet: new ones, and ones with
 * no match while the dictionary was still loading, a batch at a time (or
 * just word `id`). Returns how many are still waiting.
 */
export async function lookUpWords(db: D1Database, dict: D1Database, id?: number): Promise<{ looked: number; matched: number; remaining: number }> {
  const status = await dictStatus(dict);
  if (status.loaded === 0) return { looked: 0, matched: 0, remaining: 0 };
  const { words, remaining } = await wordsToLookUp(db, status.loaded, LOOKUPS_PER_CALL, id);
  const matches = await matchWords(dict, words);
  await saveDictInfo(
    db,
    words.map((w, i) => ({ word: w, info: dictInfo(w, matches[i]), checked: status.loaded })),
  );
  return { looked: words.length, matched: matches.filter(Boolean).length, remaining: remaining - words.length };
}

/**
 * Entries a word-parts lookup reads. A 12-character word has at most 66
 * pieces, each matching a few entries (common words first), so this is ample.
 */
const PART_ENTRIES = 500;

/** The dictionary words a long word is made of ([] when it isn't made of two or more). */
export async function wordParts(dict: D1Database, written: string): Promise<WordPart[]> {
  const word = lookupForm(written);
  const candidates = partCandidates(word);
  if (candidates.length === 0) return [];
  const entries = await entriesFor(dict, formsMatch(candidates), PART_ENTRIES);
  return splitParts(word, partInfo(entries, word));
}

// ---------------------------------------------------------------- kanji

/** The kanji entries for these characters, in the order asked, leaving out any it doesn't have (none while the kanji aren't loaded). */
export async function kanjiEntries(dict: D1Database, literals: string[]): Promise<KanjiEntry[]> {
  const wanted = [...new Set(literals)];
  if (wanted.length === 0) return [];
  try {
    // D1 takes at most 100 bound values a query.
    const batches = [];
    for (let i = 0; i < wanted.length; i += 90) batches.push(wanted.slice(i, i + 90));
    const results = await Promise.all(
      batches.map((b) => dict.prepare(`SELECT data FROM kanji WHERE literal IN (${b.map(() => '?').join(', ')})`).bind(...b).all<{ data: string }>()),
    );
    const found = new Map(results.flatMap((rows) => rows.results).map((r) => {
      const k = JSON.parse(r.data) as KanjiEntry;
      return [k.literal, k];
    }));
    return wanted.flatMap((l) => found.get(l) ?? []);
  } catch (e) {
    // The kanji table isn't there yet (its migration hasn't run).
    if (String(e).includes('no such table')) return [];
    throw e;
  }
}

/** At most this many kanji found by a reading. */
export const KANJI_BY_READING = 60;

/**
 * Kanji read `reading` (hiragana; shared/dictionary.ts readsAs), most used
 * first. The kanji table has no reading index: the scan narrows by the kana
 * in the stored JSON (on readings in katakana, kun readings without their
 * dots), and readsAs keeps the exact matches.
 */
export async function kanjiByReading(dict: D1Database, reading: string): Promise<{ total: number; kanji: KanjiEntry[] }> {
  if (!reading) return { total: 0, kanji: [] };
  try {
    const rows = await dict
      .prepare("SELECT data FROM kanji WHERE data LIKE ? OR replace(replace(data, '.', ''), '-', '') LIKE ?")
      .bind(`%"${toKatakana(reading)}"%`, `%${reading}%`)
      .all<{ data: string }>();
    const order = (k: KanjiEntry) => k.freq ?? 10_000 + k.strokes;
    const found = rows.results
      .map((r) => JSON.parse(r.data) as KanjiEntry)
      .filter((k) => readsAs(k, reading))
      .sort((a, b) => order(a) - order(b));
    return { total: found.length, kanji: found.slice(0, KANJI_BY_READING) };
  } catch (e) {
    if (String(e).includes('no such table')) return { total: 0, kanji: [] };
    throw e;
  }
}

/** How many dictionary words starting with a kanji its page shows. */
export const KANJI_DICT_WORDS = 20;

/** Dictionary words whose main written form starts with the kanji, common words first. */
export async function wordsStartingWith(dict: D1Database, literal: string, limit = KANJI_DICT_WORDS): Promise<DictEntry[]> {
  // The search index keeps each written form whole, so this is a prefix search; it also finds
  // entries where only a rarer spelling starts with it, which the head form check leaves out.
  const entries = await entriesFor(dict, `forms : ("${literal}"*)`, limit * 3);
  return entries.filter((e) => headPair(e)[0]?.startsWith(literal)).slice(0, limit);
}
