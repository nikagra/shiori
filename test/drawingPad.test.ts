import { describe, expect, it } from 'vitest';
import { fitSquare } from '../shared/drawingPad';

describe('drawing pad squares', () => {
  it('gives a fresh canvas shown 300 pixels wide 300 rows too, not its default 150 (16 Dec)', () => {
    const canvas = { width: 300, height: 150 };
    expect(fitSquare(canvas, 300, 1)).toBe(true);
    expect(canvas).toEqual({ width: 300, height: 300 });
    expect(fitSquare(canvas, 300, 1)).toBe(false);
  });

  it('has as many pixels as the screen shows', () => {
    const canvas = { width: 300, height: 150 };
    fitSquare(canvas, 160.4, 2);
    expect(canvas).toEqual({ width: 321, height: 321 });
    // Not shown yet: left as it is.
    expect(fitSquare(canvas, 0, 2)).toBe(false);
  });
});
