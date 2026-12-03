import { useEffect, useRef, useState, type PointerEvent } from 'react';

// Squares to write kanji in with a finger (Mikita, 3 Dec: practising in bed
// with only the phone). One square per kanji to write, with a dashed cross
// as on practice paper. Nothing is checked: you compare it with the answer.

type Point = [x: number, y: number];
/** A square's strokes, each a list of points in 0–1 coordinates. */
type Strokes = Point[][];

/** Line width as a share of the square's side. */
const LINE = 0.04;

function draw(canvas: HTMLCanvasElement, strokes: Strokes) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const side = canvas.width;
  ctx.clearRect(0, 0, side, side);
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

function Square({ strokes, onChange, label }: { strokes: Strokes; onChange: (s: Strokes) => void; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef<Point[] | null>(null);

  // The canvas has as many pixels as the screen shows, so lines stay sharp.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const size = () => {
      const px = Math.round(c.clientWidth * (window.devicePixelRatio || 1));
      if (px > 0 && c.width !== px) c.width = c.height = px;
      draw(c, strokes);
    };
    size();
    const observer = new ResizeObserver(size);
    observer.observe(c);
    return () => observer.disconnect();
  }, [strokes]);

  const point = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  return (
    <canvas
      ref={canvas}
      className="drawing-pad__square"
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        current.current = [point(e)];
        draw(e.currentTarget, [...strokes, current.current]);
      }}
      onPointerMove={(e) => {
        if (!current.current) return;
        current.current.push(point(e));
        draw(e.currentTarget, [...strokes, current.current]);
      }}
      onPointerUp={() => {
        if (current.current) onChange([...strokes, current.current]);
        current.current = null;
      }}
      onPointerCancel={() => {
        current.current = null;
        if (canvas.current) draw(canvas.current, strokes);
      }}
    />
  );
}

export function DrawingPad({ count }: { count: number }) {
  const [squares, setSquares] = useState<Strokes[]>(() => Array.from({ length: count }, () => []));
  // Undo takes back the last stroke drawn, in whichever square.
  const [order, setOrder] = useState<number[]>([]);
  return (
    <section className="drawing-pad stack stack--tight" aria-label="Drawing pad" data-testid="drawing-pad">
      <div className="drawing-pad__squares">
        {squares.map((strokes, i) => (
          <Square
            key={i}
            strokes={strokes}
            label={`Square ${i + 1} of ${count}: ${strokes.length} strokes`}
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
