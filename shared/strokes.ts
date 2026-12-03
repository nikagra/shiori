// Stroke order from KanjiVG (Ulrich Apel, CC BY-SA 3.0): one SVG per kanji,
// its strokes as paths in drawing order and a number by each. The app reads
// them from the jsDelivr CDN when a kanji's strokes are shown (nothing to
// load into the database), and draws them itself so they can be animated.

export const KANJIVG_CREDIT = { name: 'KanjiVG (stroke order)', by: 'Ulrich Apel', url: 'https://kanjivg.tagaini.net/' } as const;

/** Where a kanji's KanjiVG file is: its code point in five hex digits (工 → 05de5). */
export const kanjiVGUrl = (literal: string) =>
  `https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@master/kanji/${literal.codePointAt(0)!.toString(16).padStart(5, '0')}.svg`;

export interface Strokes {
  /** Each stroke's path, in drawing order. */
  paths: string[];
  /** Where each stroke's number goes, in the same order. */
  numbers: { x: number; y: number }[];
}

/** The strokes of a KanjiVG file (its viewBox is 0 0 109 109), or null when it has none. */
export function parseKanjiVG(svg: string): Strokes | null {
  const paths = [...svg.matchAll(/<path\b[^>]*\bid="kvg:[0-9a-f]+-s(\d+)"[^>]*\bd="([^"]+)"/g)]
    .map((m) => ({ n: Number(m[1]), d: m[2] }))
    .sort((a, b) => a.n - b.n)
    .map((p) => p.d);
  if (paths.length === 0) return null;
  const numbers = [...svg.matchAll(/<text\b[^>]*transform="matrix\(1 0 0 1 ([\d.]+) ([\d.]+)\)"[^>]*>(\d+)<\/text>/g)]
    .map((m) => ({ n: Number(m[3]), x: Number(m[1]), y: Number(m[2]) }))
    .sort((a, b) => a.n - b.n)
    .map(({ x, y }) => ({ x, y }));
  return { paths, numbers: numbers.length === paths.length ? numbers : [] };
}
