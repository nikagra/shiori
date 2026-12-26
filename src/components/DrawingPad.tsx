import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { fitSquare } from '../../shared/drawingPad';
import type { Strokes as KanjiStrokes } from '../../shared/strokes';
import { strokesOf } from './StrokeOrder';

// Squares to write kanji in with a finger (Mikita, 3 Dec: practising in bed
// with only the phone). One square per kanji to write, with a dashed cross
// as on practice paper. Nothing is checked: you compare it with the answer.
// One kanji gets a big square (most of a phone's width), two share the
// width, and a stroke that runs past a square's edge doesn't select the
// page around it (Mikita, 8 Dec).

type Point = [x: number, y: number];
/** A square's strokes, each a list of points in 0–1 coordinates. */
type Strokes = Point[][];

/** Line width as a share of the square's side. */
const LINE = 0.04;

/** How strong a kanji to trace over shows. */
const GHOST = 0.16;

/** KanjiVG's square, and the width its strokes are drawn at. */
const KANJIVG_SIDE = 109;
const KANJIVG_LINE = 3;

/**
 * `ghost`: a kanji to trace over, drawn from its KanjiVG strokes, the same
 * shapes the stroke order shows (Mikita, 26 Dec: a font's kanji differs
 * from them); in the font only until they load, or without a connection.
 */
function draw(canvas: HTMLCanvasElement, strokes: Strokes, ghost?: string, ghostStrokes?: KanjiStrokes | null) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const side = canvas.width;
  ctx.clearRect(0, 0, side, side);
  if (ghost && ghostStrokes) {
    ctx.save();
    ctx.globalAlpha = GHOST;
    ctx.strokeStyle = getComputedStyle(canvas).color;
    ctx.scale(side / KANJIVG_SIDE, side / KANJIVG_SIDE);
    ctx.lineWidth = KANJIVG_LINE * 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const d of ghostStrokes.paths) ctx.stroke(new Path2D(d));
    ctx.restore();
  } else if (ghost) {
    const style = getComputedStyle(canvas);
    ctx.save();
    ctx.globalAlpha = GHOST;
    ctx.fillStyle = style.color;
    ctx.font = `${Math.round(side * 0.82)}px ${style.getPropertyValue('--font-jp') || 'serif'}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ghost, side / 2, side / 2 + side * 0.03);
    ctx.restore();
  }
  ctx.strokeStyle = getComputedStyle(canvas).color;
  ctx.lineWidth = side * LINE;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const stroke of strokes) {
    ctx.beginPath();
    stroke.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * side, y * side) : ctx.lineTo(x * side, y * side)));
    // A tap is a dot.
    if (stroke.length === 1) ctx.lineTo(stroke[0][0] * side + 0.1, stroke[0][1] * side);
    ctx.stroke();
  }
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

/**
 * While any stroke is drawn, the page can't be selected (a stroke past the
 * square's edge would select it). Counted, so two fingers in two squares
 * keep it off until both are lifted.
 */
let strokesDrawn = 0;
function strokeStarted() {
  strokesDrawn++;
  document.documentElement.classList.add('drawing');
}
function strokeEnded() {
  strokesDrawn = Math.max(0, strokesDrawn - 1);
  if (strokesDrawn === 0) document.documentElement.classList.remove('drawing');
}

function Square({ strokes, onChange, label, ghost }: { strokes: Strokes; onChange: (s: Strokes) => void; label: string; ghost?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef<Point[] | null>(null);
  const [ghostStrokes, setGhostStrokes] = useState<KanjiStrokes | null>(null);
  useEffect(() => {
    setGhostStrokes(null);
    if (!ghost) return;
    let live = true;
    strokesOf(ghost).then(
      (s) => live && setGhostStrokes(s),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [ghost]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const size = () => {
      fitSquare(c, c.clientWidth, window.devicePixelRatio);
      draw(c, strokes, ghost, ghostStrokes);
    };
    size();
    const observer = new ResizeObserver(size);
    observer.observe(c);
    // Moved to a screen with another pixel ratio, it's the same size on the page: resized all the same.
    window.addEventListener('resize', size);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', size);
    };
  }, [strokes, ghost, ghostStrokes]);

  const point = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)];
  };
  const end = () => {
    if (current.current) strokeEnded();
    current.current = null;
  };
  // A square taken away mid-stroke (the question moved on) ends its stroke.
  useEffect(
    () => () => {
      if (current.current) strokeEnded();
      current.current = null;
    },
    [],
  );
  return (
    <canvas
      ref={canvas}
      className="drawing-pad__square"
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        // No text selection or drag starting from the stroke.
        e.preventDefault();
        if (!current.current) strokeStarted();
        e.currentTarget.setPointerCapture(e.pointerId);
        current.current = [point(e)];
        draw(e.currentTarget, [...strokes, current.current], ghost, ghostStrokes);
      }}
      onPointerMove={(e) => {
        if (!current.current) return;
        current.current.push(point(e));
        draw(e.currentTarget, [...strokes, current.current], ghost, ghostStrokes);
      }}
      onPointerUp={() => {
        if (current.current) onChange([...strokes, current.current]);
        end();
      }}
      onPointerCancel={() => {
        end();
        if (canvas.current) draw(canvas.current, strokes, ghost, ghostStrokes);
      }}
    />
  );
}

/** `ghost`: a kanji per square shown faintly, to trace over (a batch introduction). */
/** onDrawn: whether anything is drawn, told when that changes (and once at first). */
export function DrawingPad({ count, ghost, onDrawn }: { count: number; ghost?: readonly string[]; onDrawn?: (drawn: boolean) => void }) {
  const empty = () => Array.from({ length: count }, (): Strokes => []);
  const [squares, setSquares] = useState<Strokes[]>(empty);
  // Undo takes back the last stroke drawn, in whichever square.
  const [order, setOrder] = useState<number[]>([]);
  // The number of kanji to write can change after the pad is shown (your
  // known kanji load a moment later): the squares follow it, afresh.
  const [shownCount, setShownCount] = useState(count);
  if (shownCount !== count) {
    setShownCount(count);
    setSquares(empty());
    setOrder([]);
  }
  const drawn = order.length > 0;
  useEffect(() => onDrawn?.(drawn), [drawn]);
  return (
    <section className="drawing-pad stack stack--tight" aria-label="Drawing pad" data-testid="drawing-pad">
      <div className={`drawing-pad__squares${count <= 2 ? ` drawing-pad__squares--${count}` : ''}`}>
        {squares.map((strokes, i) => (
          <Square
            key={i}
            strokes={strokes}
            ghost={ghost?.[i]}
            label={`Square ${i + 1} of ${count}${ghost?.[i] ? `, tracing ${ghost[i]}` : ''}: ${strokes.length} strokes`}
            onChange={(s) => {
              setSquares(squares.map((x, j) => (j === i ? s : x)));
              setOrder([...order, i]);
            }}
          />
        ))}
      </div>
      <div className="row drawing-pad__actions">
        <button
          type="button"
          className="link-button small"
          disabled={order.length === 0}
          onClick={() => {
            const last = order[order.length - 1];
            setSquares(squares.map((x, j) => (j === last ? x.slice(0, -1) : x)));
            setOrder(order.slice(0, -1));
          }}
        >
          Undo
        </button>
        <button
          type="button"
          className="link-button small"
          disabled={order.length === 0}
          onClick={() => {
            setSquares(squares.map(() => []));
            setOrder([]);
          }}
        >
          Clear
        </button>
      </div>
    </section>
  );
}
