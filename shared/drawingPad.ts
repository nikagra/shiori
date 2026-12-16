// The drawing pad's canvas sizing (src/components/DrawingPad.tsx), kept apart
// so it can be tested without a browser.

/**
 * Gives a square canvas as many pixels as the screen shows, so lines stay
 * sharp: width and height both, as a canvas starts 300 × 150 and a square
 * shown 300 pixels wide kept its 150 rows, stretched (Mikita, 16 Dec: blurry
 * lines, drawn below the pointer, worse lower down). True when it changed.
 */
export function fitSquare(c: { width: number; height: number }, shownWidth: number, pixelRatio: number): boolean {
  const px = Math.round(shownWidth * (pixelRatio || 1));
  if (px <= 0 || (c.width === px && c.height === px)) return false;
  c.width = c.height = px;
  return true;
}
