// A kanji as the dictionary database stores it: KANJIDIC2 (meanings,
// readings, strokes, grade, frequency) with its parts from KRADFILE, both
// from jmdict-simplified. A kanji is its own kind of entry, beside JMdict's
// words; words and kanji are linked through the characters a word is written
// with. The loader scripts run it in Node directly, so imports name the .ts file.

import { toHiragana } from 'wanakana';
import { sqlInserts, sqlText } from './dictEntry.ts';

export interface KanjiEntry {
  literal: string;
  /** English meanings, most common first. */
  meanings: string[];
  /** On readings in katakana (コウ). */
  on: string[];
  /** Kun readings in hiragana (a few in katakana: インチ), okurigana after a dot (かま.える). */
  kun: string[];
  strokes: number;
  /** The classical (Kangxi) radical's number, 1 to 214. */
  radical: number;
  /** School grade: 1–6 taught in primary school, 8 the rest of the Jōyō kanji, 9–10 for names. */
  grade?: number;
  /** Rank among the 2,500 kanji most used in newspapers. */
  freq?: number;
  /** The parts it's drawn with, in KRADFILE's order, as they look (亻 rather than KRADFILE's 化). */
  parts?: string[];
}

/** Where the kanji data comes from, shown in Settings with the dictionary's credits. */
export const KANJI_CREDITS = [
  { name: 'KANJIDIC2 and KRADFILE', by: 'the Electronic Dictionary Research and Development Group', url: 'https://www.edrdg.org/edrdg/licence.html' },
] as const;

// ---------------------------------------------------------------- building

/** One character as jmdict-simplified's kanjidic2 JSON writes it (only the fields used here). */
export interface Kanjidic2Character {
  literal: string;
  radicals: { type: string; value: number }[];
  misc: { grade: number | null; strokeCounts: number[]; frequency: number | null };
  readingMeaning: {
    groups: { readings: { type: string; value: string }[]; meanings: { lang: string; value: string }[] }[];
  } | null;
}

/** jmdict-simplified's kradfile JSON: each kanji's parts. */
export interface Kradfile {
  version: string;
  kanji: Record<string, string[]>;
}

/**
 * KRADFILE writes some parts as a kanji that contains them, since the part
 * alone had no character of its own in JIS X 0208: 化 stands for 亻, 汁 for
 * 氵. These are the parts as they look.
 */
export const KRAD_STAND_INS: Record<string, string> = {
  化: '亻',
  个: '𠆢',
  并: '丷',
  刈: '刂',
  込: '辶',
  尚: '⺌',
  忙: '忄',
  扎: '扌',
  汁: '氵',
  犯: '犭',
  艾: '艹',
  邦: '阝',
  阡: '阝',
  老: '耂',
  杰: '灬',
  礼: '礻',
  疔: '疒',
  初: '衤',
  買: '罒',
  乞: '𠂉',
  禹: '禸',
  滴: '啇',
};

/** A part as it looks, rather than KRADFILE's stand-in. */
export const partForm = (part: string) => KRAD_STAND_INS[part] ?? part;

/** The compact entry stored in the dictionary database. */
export function toKanjiEntry(c: Kanjidic2Character, krad?: string[]): KanjiEntry {
  // A kanji lists itself when it is a part as a whole (食: 食), which isn't
  // worth showing, but a stand-in lists itself for the part it stands for
  // (化: 化 匕, with 化 meaning 亻).
  const own = KRAD_STAND_INS[c.literal];
  const parts = [...new Set((krad ?? []).flatMap((p) => (p !== c.literal ? [partForm(p)] : own ? [own] : [])))];
  const groups = c.readingMeaning?.groups ?? [];
  const readings = (type: string) => [...new Set(groups.flatMap((g) => g.readings.filter((r) => r.type === type).map((r) => r.value)))];
  const entry: KanjiEntry = {
    literal: c.literal,
    meanings: groups.flatMap((g) => g.meanings.filter((m) => m.lang === 'en').map((m) => m.value)),
    on: readings('ja_on'),
    kun: readings('ja_kun'),
    strokes: c.misc.strokeCounts[0] ?? 0,
    radical: c.radicals.find((r) => r.type === 'classical')?.value ?? 0,
  };
  if (c.misc.grade !== null) entry.grade = c.misc.grade;
  if (c.misc.frequency !== null) entry.freq = c.misc.frequency;
  if (parts.length) entry.parts = parts;
  return entry;
}

// ---------------------------------------------------------------- reading an entry

/** The classical radical as a character: the Kangxi radical, normalized to the kanji it stands for (75 → 木). */
export function radicalChar(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 214) return '';
  return String.fromCodePoint(0x2f00 + n - 1).normalize('NFKC');
}

/** "Taught in grade 5", "Jōyō kanji", "for names": what the grade means. */
export function gradeLabel(grade: number | undefined): string | null {
  if (grade === undefined) return null;
  if (grade >= 1 && grade <= 6) return `Jōyō kanji, taught in grade ${grade}`;
  if (grade === 8) return 'Jōyō kanji, taught in secondary school';
  if (grade === 9 || grade === 10) return 'Jinmeiyō kanji (used in names)';
  return null;
}

/** The word a kun reading stands for: かま.える → 構える, -す.ぎ → 過ぎ (the dash is where it joins). */
export function kunWord(literal: string, kun: string): string {
  const bare = kun.replace(/^-|-$/g, '');
  const dot = bare.indexOf('.');
  return dot < 0 ? literal : literal + bare.slice(dot + 1);
}

/** The reading of a kun reading's word: かま.える → かまえる. */
export const kunReading = (kun: string) => kun.replace(/[.-]/g, '');

/**
 * The kanji's readings, kun then on, with the ones a word reads it with
 * first and marked `used` (閉 in 閉館, read へいかん: ヘイ). `wordReading` is
 * the reading over the kanji, or over the run of kanji it's in.
 */
export function readingsIn(k: Pick<KanjiEntry, 'on' | 'kun'>, wordReading?: string): { reading: string; used: boolean }[] {
  const over = wordReading ? toHiragana(wordReading) : '';
  const mark = (reading: string) => ({ reading, used: over !== '' && over.includes(toHiragana(reading.replace(/-/g, '').split('.')[0])) });
  const kun = k.kun.map(mark);
  const on = k.on.map(mark);
  const unused = (rs: typeof kun) => rs.filter((r) => !r.used);
  // After the used ones, two kun and two on, so a kanji with many kun readings still shows its on reading (閉: ヘイ).
  return [...kun, ...on].filter((r) => r.used).concat(unused(kun).slice(0, 2), unused(on).slice(0, 2), unused(kun).slice(2), unused(on).slice(2));
}

// ---------------------------------------------------------------- loading

/** Kanji looked up at once (GET /api/kanji?c=…): enough for any word or search. */
export const KANJI_PER_LOOKUP = 20;

/**
 * What the kanji were built from: the KANJIDIC2 and KRADFILE releases in
 * dict-sources.json. A new one of either loads the kanji again (see
 * scripts/dict-load.ts).
 */
export const kanjiSourcesVersion = (sources: { kanjidic: { asset: string }; kradfile: { asset: string } }) =>
  `${sources.kanjidic.asset} + ${sources.kradfile.asset}`;

export interface KanjiChunk {
  /** "k001": loaded after the word chunks, in name order. */
  name: string;
  kanji: KanjiEntry[];
}

/** Kanji in chunks of `size`, most used first (then by school grade), so the ones you meet come in first. */
export function toKanjiChunks(kanji: KanjiEntry[], size: number): KanjiChunk[] {
  const order = (k: KanjiEntry) => k.freq ?? 10_000 + (k.grade ?? 11) * 100 + k.strokes;
  const ordered = [...kanji].sort((a, b) => order(a) - order(b) || a.literal.localeCompare(b.literal));
  const out: KanjiChunk[] = [];
  for (let i = 0; i < ordered.length; i += size) out.push({ name: `k${String(out.length + 1).padStart(3, '0')}`, kanji: ordered.slice(i, i + size) });
  return out;
}

/**
 * The SQL that loads one chunk of kanji. Rows are replaced, so a load cut off
 * halfway can simply run again, and the chunk is recorded in meta last, so
 * only a whole chunk counts as loaded. `chunks` is how many kanji chunks
 * there are (kept apart from the word chunks, so the words count as complete
 * while kanji load); `version` is kanjiSourcesVersion().
 */
export function kanjiChunkSql(chunk: KanjiChunk, version: string, chunks: number): string {
  return [
    ...sqlInserts(
      'INSERT OR REPLACE INTO kanji (literal, data) VALUES',
      chunk.kanji.map((k) => `(${sqlText(k.literal)}, ${sqlText(JSON.stringify(k))})`),
    ),
    `INSERT OR REPLACE INTO meta (key, value) VALUES ('kanji_version', ${sqlText(version)}), ('kanji_chunks', '${chunks}'), ('loaded:${chunk.name}', '${chunk.kanji.length}');`,
    '',
  ].join('\n');
}
