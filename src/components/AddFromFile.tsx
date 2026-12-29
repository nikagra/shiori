import { useState, type ReactNode } from 'react';
import { Notice } from './ui';

// Adding what was prepared outside Shiori from a JSON file (listening tests,
// chapters to read): the file is checked here first, so a hand-made one can
// be fixed from the problems listed, then sent.

export function AddFromFile<T>({
  title,
  children,
  label,
  testId,
  parse,
  send,
}: {
  title: string;
  /** What the file holds. */
  children: ReactNode;
  label: string;
  /** Prefix of the test ids: `${testId}-file`, `-added`, `-problems`. */
  testId: string;
  parse: (text: string) => { items: T[]; problems: string[] };
  /** Sends the items; resolves to what to say once they're in. */
  send: (items: T[]) => Promise<string>;
}) {
  const [problems, setProblems] = useState<string[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const read = async (file: File) => {
    setDone(null);
    const { items, problems } = parse(await file.text());
    setProblems(problems);
    if (!items.length) return;
    setSending(true);
    try {
      setDone(await send(items));
    } catch (e) {
      setProblems([(e as Error).message]);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="card stack stack--tight" aria-label={title}>
      <h2>{title}</h2>
      <p className="muted small">{children}</p>
      <label className="field">
        <span>{label}</span>
        <input
          type="file"
          accept=".json,application/json"
          disabled={sending}
          data-testid={`${testId}-file`}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void read(file);
          }}
        />
      </label>
      {sending && <p className="muted small">Adding…</p>}
      {done && (
        <Notice kind="success">
          <p data-testid={`${testId}-added`}>{done}</p>
        </Notice>
      )}
      {problems.length > 0 && (
        <Notice kind="error">
          <ul data-testid={`${testId}-problems`}>
            {problems.slice(0, 8).map((p) => (
              <li key={p}>{p}</li>
            ))}
            {problems.length > 8 && <li>…and {problems.length - 8} more</li>}
          </ul>
        </Notice>
      )}
    </section>
  );
}

/** "2 chapters added, 1 chapter updated." */
export const addedSaying = (r: { added: number; updated: number }, plural: (n: number) => string) =>
  [r.added && `${plural(r.added)} added`, r.updated && `${plural(r.updated)} updated`].filter(Boolean).join(', ') + '.';
