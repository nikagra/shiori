import { grammarPoint, GRAMMAR_STATES, isGrammarState, type GrammarState, type GrammarStates } from '../shared/grammar';
import { AppError, iso } from './db';

// Your state for each point of the grammar map (shared/grammar.ts; migration
// 0025_grammar). The map itself is in the code.

export async function grammarStates(db: D1Database): Promise<GrammarStates> {
  const { results } = await db.prepare('SELECT point_id, state FROM grammar_states').all<{ point_id: string; state: GrammarState }>();
  return Object.fromEntries(results.map((r) => [r.point_id, r.state]));
}

/** Sets a point's state, or back to "not yet" with null. */
export async function setGrammarState(db: D1Database, id: string, state: unknown, now: Date): Promise<GrammarStates> {
  if (!grammarPoint(id)) throw new AppError(404, 'no such grammar point');
  if (state === null) await db.prepare('DELETE FROM grammar_states WHERE point_id = ?').bind(id).run();
  else if (isGrammarState(state))
    await db
      .prepare(
        'INSERT INTO grammar_states (point_id, state, updated_at) VALUES (?, ?, ?) ON CONFLICT (point_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at',
      )
      .bind(id, state, iso(now))
      .run();
  else throw new AppError(400, `state must be ${GRAMMAR_STATES.join(', ')} or null`);
  return grammarStates(db);
}
