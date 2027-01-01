// The grammar map (Mikita, 1 Jan 2027): N5 and N4 grammar in one structure,
// so a point learned a year after its neighbours still sits beside them.
// Two layers: building blocks (the forms of verbs, adjectives and nouns, and
// the particles), which mean little alone but everything is built from, and
// families by what you want to say (reasons, purpose, if and when…), where
// points that do a similar job stand side by side with one line on how they
// differ. Each point says how it attaches to each kind of word, and each
// part of that leads to its block; a block lists the points built on it.
//
// The map is data in the code (shared/grammarMap.ts), drafted by Claude and
// checked by a second agent; only your state for each point is in the
// database (migration 0025_grammar).

import { GRAMMAR_FAMILIES, GRAMMAR_POINTS } from './grammarMap.ts';

export type GrammarLayer = 'blocks' | 'meaning';

export interface GrammarFamily {
  id: string;
  title: string;
  layer: GrammarLayer;
  /** One line on what the family is for, or what its points share. */
  intro: string;
}

/**
 * One row of how a point is made: what it attaches to ("Verb", "な-adj.",
 * "う つ る" in a block's rules), how, an example, and the block it's built
 * on, if any.
 */
export interface Formation {
  with: string;
  how: string;
  eg?: string;
  block?: string;
}

/** A sentence with readings in brackets after the kanji they read (宿題[しゅくだい]), and its English. */
export interface GrammarExample {
  ja: string;
  en: string;
}

export interface GrammarPoint {
  /** Its address: #/grammar/te-kara. */
  id: string;
  family: string;
  /** As a learner looks it up: ～てから. */
  pattern: string;
  /** From the common JLPT lists (none official since 2010), so it can be a level off between lists. */
  level: 'N5' | 'N4';
  meaning: string;
  /** How it differs from the others in its family, in a line: the family's screen lists these side by side. */
  gist: string;
  forms: Formation[];
  examples: GrammarExample[];
  /** Points it's easy to mix it up with (in its family or not), and how to tell them apart. */
  compare?: { id: string; note: string }[];
  /** Other families that list it too (a link, not a copy). */
  also?: string[];
  /** Other spellings to find it by, and the way reading notes may write it: からだ, ないために. */
  keys?: string[];
}

/** Your state for a point: not yet (no row), met at school, or known. */
export const GRAMMAR_STATES = ['school', 'known'] as const;
export type GrammarState = (typeof GRAMMAR_STATES)[number];
export const GRAMMAR_STATE_LABELS: [GrammarState | null, string][] = [
  [null, 'Not yet'],
  ['school', 'At school'],
  ['known', 'I know it'],
];
export const isGrammarState = (v: unknown): v is GrammarState => (GRAMMAR_STATES as readonly unknown[]).includes(v);

export type GrammarStates = Record<string, GrammarState>;

export { GRAMMAR_FAMILIES, GRAMMAR_POINTS };

const POINTS = new Map(GRAMMAR_POINTS.map((p) => [p.id, p]));
const FAMILIES = new Map(GRAMMAR_FAMILIES.map((f) => [f.id, f]));

export const grammarPoint = (id: string) => POINTS.get(id) ?? null;
export const grammarFamily = (id: string) => FAMILIES.get(id) ?? null;

/** A family's own points, in order, then the ones it lists from other families. */
export function familyPoints(familyId: string): {
  own: GrammarPoint[];
  linked: GrammarPoint[];
} {
  return {
    own: GRAMMAR_POINTS.filter((p) => p.family === familyId),
    linked: GRAMMAR_POINTS.filter((p) => p.also?.includes(familyId)),
  };
}

/** The points built on a block: each uses it in one of its forms. */
export function usedIn(blockId: string): GrammarPoint[] {
  return GRAMMAR_POINTS.filter((p) => p.id !== blockId && p.forms.some((f) => f.block === blockId));
}

/** The points that name this one to compare with, beyond those it names itself. */
export function comparedBy(id: string): GrammarPoint[] {
  const own = new Set(grammarPoint(id)?.compare?.map((c) => c.id));
  return GRAMMAR_POINTS.filter((p) => !own.has(p.id) && p.compare?.some((c) => c.id === id));
}

/** A pattern as it's looked up: no ～, spaces or notes in brackets, and a ~ or 〜 the same as ～. */
export function normalPattern(s: string): string {
  return s
    .replace(/[(（][^)）]*[)）]/g, '')
    .replace(/[～〜~・\s]/g, '')
    .toLowerCase();
}

// A bare pattern both layers share (と, で) is the meaning family's point: a reading note's ～と is "when", not the particle.
const BY_PATTERN = new Map<string, GrammarPoint>();
const layerOf = (p: GrammarPoint) => FAMILIES.get(p.family)?.layer;
for (const p of [...GRAMMAR_POINTS.filter((p) => layerOf(p) === 'meaning'), ...GRAMMAR_POINTS.filter((p) => layerOf(p) === 'blocks')])
  for (const k of [p.pattern, ...(p.keys ?? [])]) {
    const n = normalPattern(k);
    if (n && !BY_PATTERN.has(n)) BY_PATTERN.set(n, p);
  }

/** The point a reading note's pattern is (～から, ～ために), or null for one the map doesn't have. */
export const pointForPattern = (pattern: string) => BY_PATTERN.get(normalPattern(pattern)) ?? null;

/**
 * Points for a search: a Japanese pattern (ために, てから), or English words
 * in a point's meaning or gist (because, in order to). Patterns that match
 * exactly come first, then ones that start with it, then the rest.
 */
export function searchGrammar(q: string, limit = 5): GrammarPoint[] {
  const query = q.trim();
  if (!query) return [];
  const japanese = /[\u3040-\u30ff\u3400-\u9fff]/.test(query);
  const scored: [number, GrammarPoint][] = [];
  if (japanese) {
    const n = normalPattern(query);
    if (!n) return [];
    for (const p of GRAMMAR_POINTS) {
      const keys = [p.pattern, ...(p.keys ?? [])].map(normalPattern);
      const score = keys.includes(n) ? 0 : keys.some((k) => k.startsWith(n)) ? 1 : keys.some((k) => k.includes(n)) ? 2 : -1;
      if (score >= 0) scored.push([score, p]);
    }
  } else {
    const words = query
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 1);
    if (!words.length) return [];
    for (const p of GRAMMAR_POINTS) {
      const text = `${p.meaning} ${p.gist}`.toLowerCase();
      if (words.every((w) => new RegExp(`\\b${w.replace(/[^a-z0-9'-]/g, '')}`).test(text)))
        scored.push([p.meaning.toLowerCase().includes(query.toLowerCase()) ? 0 : 1, p]);
    }
  }
  return scored
    .sort((a, b) => a[0] - b[0])
    .slice(0, limit)
    .map(([, p]) => p);
}

/** How many of these points you know, and how many you met at school. */
export function stateCounts(points: GrammarPoint[], states: GrammarStates) {
  return {
    known: points.filter((p) => states[p.id] === 'known').length,
    school: points.filter((p) => states[p.id] === 'school').length,
    total: points.length,
  };
}
