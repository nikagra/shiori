import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kanjiVGUrl, parseKanjiVG } from '../shared/strokes';

describe('stroke order', () => {
  it('finds a kanji’s KanjiVG file by its code point', () => {
    expect(kanjiVGUrl('工')).toMatch(/\/kanji\/05de5\.svg$/);
    expect(kanjiVGUrl('𠮟')).toMatch(/\/kanji\/20b9f\.svg$/);
  });

  it('reads the strokes in order, with their numbers', () => {
    const svg = readFileSync(join(import.meta.dirname, 'fixtures', 'kanjivg_05de5.svg'), 'utf8');
    const strokes = parseKanjiVG(svg)!;
    expect(strokes.paths).toHaveLength(3);
    expect(strokes.paths[0]).toMatch(/^M25\.25,27\.4/);
    expect(strokes.numbers).toEqual([
      { x: 18.5, y: 28.5 },
      { x: 45.5, y: 40.5 },
      { x: 7.5, y: 84.5 },
    ]);
    expect(parseKanjiVG('<svg></svg>')).toBeNull();
  });
});
