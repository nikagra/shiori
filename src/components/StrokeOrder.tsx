import { useEffect, useState, type CSSProperties } from 'react';
import { kanjiVGUrl, parseKanjiVG, type Strokes } from '../../shared/strokes';

// A kanji's stroke order (KanjiVG): the strokes drawn one after another,
// each numbered, as in a stroke-order chart. Replay draws them again. The
// files come from a CDN the first time; without a connection it says so.

const loaded = new Map<string, Promise<Strokes | null>>();

/** A kanji's KanjiVG strokes, fetched once (also the faint copy to trace over in DrawingPad). */
export function strokesOf(literal: string): Promise<Strokes | null> {
  let p = loaded.get(literal);
  if (!p) {
    p = fetch(kanjiVGUrl(literal)).then((r) => (r.ok ? r.text().then(parseKanjiVG) : null));
    // A failed fetch can be tried again later.
    p.catch(() => loaded.delete(literal));
    loaded.set(literal, p);
  }
  return p;
}

/** Seconds per stroke. */
const STROKE_TIME = 0.6;

export function StrokeOrder({ literal, size = 'large' }: { literal: string; size?: 'large' | 'small' }) {
  const [strokes, setStrokes] = useState<Strokes | null | 'loading' | 'failed'>('loading');
  const [play, setPlay] = useState(0);
  useEffect(() => {
    let live = true;
    setStrokes('loading');
    strokesOf(literal).then(
      (s) => live && setStrokes(s),
      () => live && setStrokes('failed'),
    );
    return () => {
      live = false;
    };
  }, [literal]);

  if (strokes === 'loading') return <p className="muted small">Loading the stroke order…</p>;
  if (strokes === 'failed') return <p className="muted small">The stroke order needs a connection.</p>;
  if (strokes === null) return null;
  return (
    <figure className={`stroke-order stroke-order--${size}`} data-testid="stroke-order">
      <svg key={play} viewBox="0 0 109 109" role="img" aria-label={`${literal}: ${strokes.paths.length} strokes, in order`}>
        <g className="stroke-order__ghost">
          {strokes.paths.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        <g className="stroke-order__ink">
          {strokes.paths.map((d, i) => (
            <path key={i} d={d} pathLength={1} style={{ animationDelay: `${i * STROKE_TIME}s` } as CSSProperties} />
          ))}
        </g>
        {size === 'large' && (
          <g className="stroke-order__numbers">
            {strokes.numbers.map(({ x, y }, i) => (
              <text key={i} x={x} y={y}>
                {i + 1}
              </text>
            ))}
          </g>
        )}
      </svg>
      <figcaption className="row row--between">
        <span className="small muted">{strokes.paths.length} strokes</span>
        <button type="button" className="link-button small" onClick={() => setPlay((n) => n + 1)}>
          Replay
        </button>
      </figcaption>
    </figure>
  );
}

/**
 * Stroke order folded away until you open it (Mikita, 3 Dec: shown by
 * default it gives the answer away and takes the screen). Each kanji is
 * fetched and drawn when it opens.
 */
export function StrokeOrderDetails({ literals, size = 'large' }: { literals: readonly string[]; size?: 'large' | 'small' }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="more" onToggle={(e) => setOpen(e.currentTarget.open)} data-testid="stroke-order-details">
      <summary>Stroke order</summary>
      {open && (
        <div className="stroke-order-row" role="group" aria-label="Stroke order">
          {literals.map((c) => (
            <StrokeOrder key={c} literal={c} size={size} />
          ))}
        </div>
      )}
    </details>
  );
}
