// A kanji as the dictionary database stores it: KANJIDIC2 (meanings,
// readings, strokes, grade, frequency) with its parts from KRADFILE, both
// from jmdict-simplified. A kanji is its own kind of entry, beside JMdict's
// words; words and kanji are linked through the characters a word is written
// with. No imports, so the loader scripts run it in Node directly.

export interface KanjiEntry {
  literal: string;
  /** English meanings, most common first. */
  meanings: string[];
  /** On readings in katakana (コウ). */
  on: string[];
  /** Kun readings in hiragana, okurigana after a dot (かま.える). */
  kun: string[];
  strokes: number;
  /** The classical (Kangxi) radical's number, 1 to 214. */
  radical: number;
  /** School grade: 1–6 taught in primary school, 8 the rest of the Jōyō kanji, 9–10 for names. */
  grade?: number;
  /** Rank among the 2,500 kanji most used in newspapers. */
  freq?: number;
  /** The parts it's drawn with (KRADFILE), fewest strokes first. */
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

/** The compact entry stored in the dictionary database. */
export function toKanjiEntry(c: Kanjidic2Character, parts?: string[]): KanjiEntry {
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
  if (parts?.length) entry.parts = parts;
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

/** The word a kun reading stands for: かま.える → 構える, -すぎ → 過ぎ (the dash is where it joins). */
export function kunWord(literal: string, kun: string): string {
  const bare = kun.replace(/^-|-$/g, '');
  const dot = bare.indexOf('.');
  return dot < 0 ? literal : literal + bare.slice(dot + 1);
}

/** The reading of a kun reading's word: かま.える → かまえる. */
export const kunReading = (kun: string) => kun.replace(/[.-]/g, '');

// ---------------------------------------------------------------- loading

/** A SQL string literal. */
const sqlText = (s: string) => `'${s.replace(/'/g, "''")}'`;
/** D1 refuses statements over 100 KB, so inserts go in batches well under it (in UTF-8 bytes). */
const MAX_STATEMENT = 50_000;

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
 * only a whole chunk counts as loaded. `chunks` is every chunk, words and
 * kanji together; `version` is the KANJIDIC2 version.
 */
export function kanjiChunkSql(chunk: KanjiChunk, version: string, chunks: number): string {
  const head = 'INSERT OR REPLACE INTO kanji (literal, data) VALUES';
  const statements: string[] = [];
  let batch: string[] = [];
  let size = 0;
  for (const k of chunk.kanji) {
    const row = `(${sqlText(k.literal)}, ${sqlText(JSON.stringify(k))})`;
    const length = new TextEncoder().encode(row).length;
    if (batch.length && size + length > MAX_STATEMENT) {
      statements.push(`${head}\n${batch.join(',\n')};`);
      batch = [];
      size = 0;
    }
    batch.push(row);
    size += length + 2;
  }
  if (batch.length) statements.push(`${head}\n${batch.join(',\n')};`);
  return [
    ...statements,
    `INSERT OR REPLACE INTO meta (key, value) VALUES ('kanji_version', ${sqlText(version)}), ('chunks', '${chunks}'), ('loaded:${chunk.name}', '${chunk.kanji.length}');`,
    '',
  ].join('\n');
}
