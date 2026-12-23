import type { Direction, StoredCard } from '../shared/scheduler';
import { BACKUP_TABLES, LISTS_FROM_LABELS } from '../shared/backup';
import { SAKURA_N4_SEED } from '../shared/kanjiLessons';
import { MY_PAIRS_SEED } from '../shared/pairSeed';
import { MY_PAIRS_SENTENCES } from '../shared/pairSentences';
import { iso } from './db';

// What the end-to-end tests need: reset and time travel.

export async function resetAll(db: D1Database): Promise<void> {
  // Children before parents, for the foreign keys. Then the starting lists,
  // the Sakura N4 course and the first pair set again, as after the migrations.
  await db.batch([...BACKUP_TABLES].reverse().map((t) => db.prepare(`DELETE FROM ${t}`)));
  const seed = [LISTS_FROM_LABELS, SAKURA_N4_SEED, MY_PAIRS_SEED, MY_PAIRS_SENTENCES].join('\n').split(/;\s*$/m).filter((sql) => sql.trim());
  await db.batch(seed.map((sql) => db.prepare(sql)));
}

/** Gives every card of a word this many lapses, to reach a leech quickly in end-to-end tests. */
export async function setLapses(db: D1Database, wordId: number, lapses: number): Promise<void> {
  const rows = await db.prepare('SELECT id, fsrs FROM cards WHERE word_id = ?').bind(wordId).all<{ id: number; fsrs: string }>();
  for (const r of rows.results) {
    const card = { ...(JSON.parse(r.fsrs) as StoredCard), lapses };
    await db.prepare('UPDATE cards SET lapses = ?, fsrs = ? WHERE id = ?').bind(lapses, JSON.stringify(card), r.id).run();
  }
}

/** Makes cards due now (all, or one direction), to exercise reviews in end-to-end tests. */
export async function makeAllDue(db: D1Database, now: Date, direction?: Direction): Promise<void> {
  const rows = direction
    ? await db.prepare('SELECT id, fsrs FROM cards WHERE direction = ?').bind(direction).all<{ id: number; fsrs: string }>()
    : await db.prepare('SELECT id, fsrs FROM cards').all<{ id: number; fsrs: string }>();
  for (const r of rows.results) {
    const card = { ...(JSON.parse(r.fsrs) as StoredCard), due: iso(now) };
    await db.prepare('UPDATE cards SET due = ?, fsrs = ? WHERE id = ?').bind(card.due, JSON.stringify(card), r.id).run();
  }
}
