import {
  BLANK,
  MAX_PAIR_TEXT,
  MAX_PAIR_WORD,
  MAX_SENTENCE,
  MAX_SENTENCES,
  PAIR_KINDS,
  PAIR_SIDES,
  pairText,
  sameWord,
  type Pair,
  type PairInput,
  type PairKind,
  type PairRef,
  type PairSentence,
  type PairSetDetail,
  type PairSetSummary,
  type PairSide,
  type PairWord,
} from '../shared/pairs';
import { AppError, cleanText, iso, isUniqueViolation } from './db';
import { fields } from './kanjiCourses';

// Pairs and pair sets (shared/pairs.ts; migration 0014_pairs). Each change is
// one D1 batch.

interface PairRow {
  id: number;
  kind: PairKind;
  first_kanji: string | null;
  first_kana: string;
  first_seq: number | null;
  first_meaning: string;
  second_kanji: string | null;
  second_kana: string;
  second_seq: number | null;
  second_meaning: string;
  hook: string | null;
  introduced_at: string | null;
}

interface SentenceRow {
  pair_id: number;
  side: PairSide;
  sentence: string;
  hint: string | null;
  answer: string;
}

const side = (r: PairRow, s: PairSide): PairWord => ({ kanji: r[`${s}_kanji`], kana: r[`${s}_kana`], seq: r[`${s}_seq`], meaning: r[`${s}_meaning`] });

/** The pairs with these ids, in that order, each with its sentences and sets. */
export async function pairsById(db: D1Database, ids: number[]): Promise<Pair[]> {
  if (!ids.length) return [];
  const list = JSON.stringify(ids);
  const [rows, sentences, sets] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT * FROM pairs WHERE id IN (SELECT value FROM json_each(?))').bind(list),
    db.prepare('SELECT pair_id, side, sentence, hint, answer FROM pair_sentences WHERE pair_id IN (SELECT value FROM json_each(?)) ORDER BY position, id').bind(list),
    db.prepare('SELECT pair_id, set_id FROM pair_set_pairs WHERE pair_id IN (SELECT value FROM json_each(?)) ORDER BY set_id').bind(list),
  ]);
  const byId = new Map((rows.results as unknown as PairRow[]).map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const r = byId.get(id);
    if (!r) return [];
    return [
      {
        id: r.id,
        kind: r.kind,
        first: side(r, 'first'),
        second: side(r, 'second'),
        hook: r.hook,
        sentences: (sentences.results as unknown as SentenceRow[])
          .filter((s) => s.pair_id === id)
          .map(({ side, sentence, hint, answer }) => ({ side, sentence, hint, answer })),
        sets: (sets.results as { pair_id: number; set_id: number }[]).filter((s) => s.pair_id === id).map((s) => s.set_id),
        introduced: r.introduced_at !== null,
      },
    ];
  });
}

export async function getPair(db: D1Database, id: number): Promise<Pair> {
  const [pair] = await pairsById(db, [id]);
  if (!pair) throw new AppError(404, 'pair not found');
  return pair;
}

// ---------------------------------------------------------------- sets

export async function listSets(db: D1Database): Promise<PairSetSummary[]> {
  const { results } = await db
    .prepare('SELECT s.id, s.name, (SELECT COUNT(*) FROM pair_set_pairs p WHERE p.set_id = s.id) AS count FROM pair_sets s ORDER BY s.position, s.id')
    .all<PairSetSummary>();
  return results;
}

async function setExists(db: D1Database, id: number) {
  const row = await db.prepare('SELECT id, name FROM pair_sets WHERE id = ?').bind(id).first<{ id: number; name: string }>();
  if (!row) throw new AppError(404, 'pair set not found');
  return row;
}

/** A set with its pairs in its order. */
export async function getSet(db: D1Database, id: number): Promise<PairSetDetail> {
  const set = await setExists(db, id);
  const { results } = await db.prepare('SELECT pair_id FROM pair_set_pairs WHERE set_id = ? ORDER BY position, pair_id').bind(id).all<{ pair_id: number }>();
  const pairs = await pairsById(
    db,
    results.map((r) => r.pair_id),
  );
  return { ...set, count: pairs.length, pairs };
}

const setName = (value: unknown) => cleanText(value, 'a set name', MAX_PAIR_TEXT, true);
const nameTaken = (e: unknown) => isUniqueViolation(e) && new AppError(409, 'there is already a set with that name');

export async function createSet(db: D1Database, body: unknown, now: Date): Promise<{ id: number }> {
  const name = setName(fields<{ name: string }>(body).name);
  try {
    const row = await db
      .prepare(
        `INSERT INTO pair_sets (name, position, created_at, updated_at)
         VALUES (?, (SELECT IFNULL(MAX(position), 0) + 1 FROM pair_sets), ?, ?) RETURNING id`,
      )
      .bind(name, iso(now), iso(now))
      .first<{ id: number }>();
    return { id: row!.id };
  } catch (e) {
    throw nameTaken(e) || e;
  }
}

export async function renameSet(db: D1Database, id: number, body: unknown, now: Date): Promise<void> {
  const name = setName(fields<{ name: string }>(body).name);
  await setExists(db, id);
  try {
    await db.prepare('UPDATE pair_sets SET name = ?, updated_at = ? WHERE id = ?').bind(name, iso(now), id).run();
  } catch (e) {
    throw nameTaken(e) || e;
  }
}

/** Deletes a set; its pairs that are in no other set go with it, their review included. */
export async function deleteSet(db: D1Database, id: number): Promise<{ pairsDeleted: number }> {
  await setExists(db, id);
  const { results } = await db
    .prepare('SELECT pair_id FROM pair_set_pairs WHERE set_id = ? AND pair_id NOT IN (SELECT pair_id FROM pair_set_pairs WHERE set_id != ?)')
    .bind(id, id)
    .all<{ pair_id: number }>();
  const only = JSON.stringify(results.map((r) => r.pair_id));
  // A pair still in another set is never deleted, even if it joined one since.
  const unshared = 'IN (SELECT value FROM json_each(?)) AND id NOT IN (SELECT pair_id FROM pair_set_pairs WHERE set_id != ?)';
  const theirs = (table: string) => db.prepare(`DELETE FROM ${table} WHERE pair_id IN (SELECT id FROM pairs WHERE id ${unshared})`).bind(only, id);
  const out = await db.batch([
    theirs('pair_practice'),
    theirs('pair_review_log'),
    theirs('pair_cards'),
    theirs('pair_sentences'),
    db.prepare('DELETE FROM pair_set_pairs WHERE set_id = ?').bind(id),
    db.prepare(`DELETE FROM pairs WHERE id ${unshared}`).bind(only, id),
    db.prepare('DELETE FROM pair_sets WHERE id = ?').bind(id),
  ]);
  return { pairsDeleted: out[5].meta.changes };
}

// ---------------------------------------------------------------- pairs

function word(value: unknown, what: string): PairWord {
  const input = fields<PairWord>(value);
  const kanji = cleanText(input.kanji, `the ${what}'s kanji`, MAX_PAIR_WORD, false);
  const seq = input.seq ?? null;
  if (seq !== null && (typeof seq !== 'number' || !Number.isInteger(seq) || seq <= 0)) throw new AppError(400, `the ${what}'s seq must be a dictionary entry number or null`);
  return {
    kanji: kanji || null,
    kana: cleanText(input.kana, `the ${what}'s kana`, MAX_PAIR_WORD, true),
    seq,
    meaning: cleanText(input.meaning, `the ${what}'s meaning`, MAX_PAIR_TEXT, true),
  };
}

function sentences(value: unknown): PairSentence[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new AppError(400, 'sentences must be a list');
  const out = value.map((v): PairSentence => {
    const input = fields<PairSentence>(v);
    if (!PAIR_SIDES.includes(input.side as PairSide)) throw new AppError(400, 'a sentence side must be first or second');
    const sentence = cleanText(input.sentence, 'a sentence', MAX_SENTENCE, true);
    if (!sentence.includes(BLANK)) throw new AppError(400, `a sentence needs ${BLANK} where the verb goes`);
    const hint = cleanText(input.hint, 'a hint', MAX_PAIR_TEXT, false);
    return { side: input.side as PairSide, sentence, hint: hint || null, answer: cleanText(input.answer, 'an answer', MAX_PAIR_WORD, true) };
  });
  for (const s of PAIR_SIDES) if (out.filter((x) => x.side === s).length > MAX_SENTENCES) throw new AppError(400, `a side can have at most ${MAX_SENTENCES} sentences`);
  return out;
}

/** A pair from a request: everything checked, sets included (one or more, each a set). */
async function pairInput(db: D1Database, body: unknown): Promise<PairInput> {
  const input = fields<PairInput>(body);
  const kind = input.kind ?? 'transitivity';
  if (!PAIR_KINDS.includes(kind as PairKind)) throw new AppError(400, `kind must be one of ${PAIR_KINDS.join(', ')}`);
  const first = word(input.first, 'first word');
  const second = word(input.second, 'second word');
  if (sameWord(first, second)) throw new AppError(400, 'a pair needs two different words');
  const hook = cleanText(input.hook, 'a hook', MAX_PAIR_TEXT, false);
  const sets = input.sets;
  if (!Array.isArray(sets) || !sets.length || !sets.every((s) => Number.isInteger(s))) throw new AppError(400, 'sets must list one or more set ids');
  const unique = [...new Set(sets as number[])];
  const known = await db.prepare('SELECT COUNT(*) AS n FROM pair_sets WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(unique)).first<{ n: number }>();
  if (known!.n !== unique.length) throw new AppError(404, 'pair set not found');
  return { kind: kind as PairKind, first, second, hook: hook || null, sentences: sentences(input.sentences), sets: unique };
}

/** Refuses a pair you have already (the same two words, in the same order), other than `self`. */
async function refuseDuplicate(db: D1Database, p: PairInput, self: number | null) {
  const { results } = await db
    .prepare('SELECT * FROM pairs WHERE first_kana = ? AND second_kana = ? AND id != ?')
    .bind(p.first.kana, p.second.kana, self ?? 0)
    .all<PairRow>();
  if (results.some((r) => sameWord(side(r, 'first'), p.first) && sameWord(side(r, 'second'), p.second))) throw new AppError(409, `you have ${pairText(p)} already`);
}

const pairValues = (p: PairInput) => [
  p.kind,
  p.first.kanji,
  p.first.kana,
  p.first.seq,
  p.first.meaning,
  p.second.kanji,
  p.second.kana,
  p.second.seq,
  p.second.meaning,
  p.hook,
];

/**
 * SQL for the pair: its id, or (null) the pair just made in the same batch,
 * the newest one, as a batch runs as one transaction.
 */
const pairIdSql = (pairId: number | null) => (pairId === null ? '(SELECT MAX(id) FROM pairs)' : '?');
const pairIdArgs = (pairId: number | null) => (pairId === null ? [] : [pairId]);

function sentenceStatements(db: D1Database, pairId: number | null, list: PairSentence[]) {
  return list.map((s, i) =>
    db
      .prepare(`INSERT INTO pair_sentences (pair_id, side, sentence, hint, answer, position) VALUES (${pairIdSql(pairId)}, ?, ?, ?, ?, ?)`)
      .bind(...pairIdArgs(pairId), s.side, s.sentence, s.hint, s.answer, i + 1),
  );
}

/** Puts the pair at the end of each of these sets it isn't in yet. */
function joinSets(db: D1Database, pairId: number | null, sets: number[]) {
  return sets.map((setId) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO pair_set_pairs (set_id, pair_id, position)
         VALUES (?, ${pairIdSql(pairId)}, (SELECT IFNULL(MAX(position), 0) + 1 FROM pair_set_pairs WHERE set_id = ?))`,
      )
      .bind(setId, ...pairIdArgs(pairId), setId),
  );
}

export async function createPair(db: D1Database, body: unknown, now: Date): Promise<Pair> {
  const p = await pairInput(db, body);
  await refuseDuplicate(db, p, null);
  // One batch: the pair, its sentences and its sets, or nothing.
  const [made] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO pairs (kind, first_kanji, first_kana, first_seq, first_meaning, second_kanji, second_kana, second_seq, second_meaning, hook, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(...pairValues(p), iso(now), iso(now)),
    ...sentenceStatements(db, null, p.sentences),
    ...joinSets(db, null, p.sets),
  ]);
  return getPair(db, made.results[0].id);
}

/** Replaces a pair with what you send: its words, hook, sentences and sets. */
export async function updatePair(db: D1Database, id: number, body: unknown, now: Date): Promise<Pair> {
  await getPair(db, id);
  const p = await pairInput(db, body);
  await refuseDuplicate(db, p, id);
  await db.batch([
    db
      .prepare(
        `UPDATE pairs SET kind = ?, first_kanji = ?, first_kana = ?, first_seq = ?, first_meaning = ?, second_kanji = ?, second_kana = ?,
           second_seq = ?, second_meaning = ?, hook = ?, updated_at = ? WHERE id = ?`,
      )
      .bind(...pairValues(p), iso(now), id),
    db.prepare('DELETE FROM pair_sentences WHERE pair_id = ?').bind(id),
    ...sentenceStatements(db, id, p.sentences),
    db.prepare('DELETE FROM pair_set_pairs WHERE pair_id = ? AND set_id NOT IN (SELECT value FROM json_each(?))').bind(id, JSON.stringify(p.sets)),
    ...joinSets(db, id, p.sets),
  ]);
  return getPair(db, id);
}

/** Deletes a pair, its review included. */
export async function deletePair(db: D1Database, id: number): Promise<void> {
  await getPair(db, id);
  await db.batch([
    db.prepare('DELETE FROM pair_practice WHERE pair_id = ?').bind(id),
    db.prepare('DELETE FROM pair_review_log WHERE pair_id = ?').bind(id),
    db.prepare('DELETE FROM pair_cards WHERE pair_id = ?').bind(id),
    db.prepare('DELETE FROM pair_sentences WHERE pair_id = ?').bind(id),
    db.prepare('DELETE FROM pair_set_pairs WHERE pair_id = ?').bind(id),
    db.prepare('DELETE FROM pairs WHERE id = ?').bind(id),
  ]);
}

/**
 * The pairs a word is in: by its dictionary entry, or by its spelling and kana
 * when the word or the pair side has none.
 */
export async function pairsOfWord(db: D1Database, w: { seq: number | null; kanji: string | null; kana: string }): Promise<PairRef[]> {
  const { results } = await db.prepare('SELECT * FROM pairs WHERE first_kana = ? OR second_kana = ? ORDER BY id').bind(w.kana, w.kana).all<PairRow>();
  const me: PairWord = { ...w, meaning: '' };
  return results.flatMap((r) => {
    const sides = PAIR_SIDES.filter((s) => sameWord(side(r, s), me));
    return sides.length ? [{ id: r.id, kind: r.kind, text: pairText({ first: side(r, 'first'), second: side(r, 'second') }), side: sides[0] }] : [];
  });
}
