-- The grammar map (Mikita, 1 Jan 2027; shared/grammar.ts): the map itself is
-- data in the code; this keeps your state for each point or block, by its id
-- (te-kara, v-te). No row is "not yet".
CREATE TABLE grammar_states (
  point_id TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK (state IN ('school', 'known')),
  updated_at TEXT NOT NULL
);
