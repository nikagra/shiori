import { useEffect, useState } from 'react';
import { api } from '../api';
import { listeningGoHref } from '../nav';
import { Notice, plural } from './ui';
import { LISTENING_PARTS, STATS_FROM, TRAP_KINDS, type ListeningStats } from '../../shared/listening';

// "What catches you" on the Listening tab (step 2 of "Listening, JLPT
// style"): your first answers by part, the traps your wrong ones fell into,
// and a round of questions with the trap that catches you most.

const percent = (right: number, of: number) => `${Math.round((100 * right) / of)}%`;

export function ListeningStatsCard({ version }: { version: number }) {
  const [stats, setStats] = useState<ListeningStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.listeningStats().then(setStats, (e: Error) => setError(e.message));
  }, [version]);

  if (error) return <Notice kind="error">Could not load what catches you: {error}</Notice>;
  if (!stats || stats.answered === 0) return null;
  const top = stats.traps[0];
  return (
    <section className="card stack stack--tight" aria-label="What catches you" data-testid="listening-stats">
      <h2>What catches you</h2>
      <p className="muted small">
        From your first answers ({stats.answered}).
        {stats.answered < STATS_FROM && ` The numbers say more after about ${STATS_FROM}.`}
      </p>
      <h3>By part</h3>
      <ul className="plain-list listening-stats" data-testid="listening-stats-parts">
        {stats.parts.map((p) => (
          <li key={p.part}>
            <span>
              <span lang="ja">問題{p.part}</span> {LISTENING_PARTS[p.part].en}
            </span>
            <span>
              <strong>{percent(p.right, p.answered)}</strong> <span className="muted small">{p.right} of {p.answered}</span>
            </span>
          </li>
        ))}
      </ul>
      <h3>By trap</h3>
      {stats.traps.length === 0 ? (
        <p className="muted small">No wrong answer with a known trap yet.</p>
      ) : (
        <ul className="plain-list listening-stats" data-testid="listening-stats-traps">
          {stats.traps.map((t) => (
            <li key={t.kind}>
              <span>{TRAP_KINDS[t.kind]}</span>
              <span>{plural(t.count, 'time')}</span>
            </li>
          ))}
        </ul>
      )}
      {top && top.left > 0 && (
        <a className="button" href={listeningGoHref(undefined, top.kind)} data-testid="listening-practise-trap">
          Practise “{TRAP_KINDS[top.kind]}”
        </a>
      )}
    </section>
  );
}
