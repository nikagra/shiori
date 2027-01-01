import { useEffect, useState } from 'react';
import { api } from '../api';
import { hashFor } from '../nav';
import { nearestTest, testIn, type KanjiTestPlan } from '../../shared/kanjiTest';

// The way into kanji test practice (#/kanji-test): on the Kanji screen always,
// on Today while a test is coming up, with how many days are left to the nearest.

export function KanjiTestCard({ onlyBeforeTest = false }: { onlyBeforeTest?: boolean }) {
  const [tests, setTests] = useState<KanjiTestPlan[] | null>(null);
  useEffect(() => {
    // Only a way in: when it can't load, the card isn't shown.
    api.kanjiTests().then(setTests, () => undefined);
  }, []);
  if (!tests) return null;
  const next = nearestTest(tests, new Date());
  if (onlyBeforeTest && !next) return null;
  return (
    <section className="card stack stack--tight" aria-label="Kanji test" data-testid="kanji-test-card">
      <div className="row row--between">
        <h2>{next ? next.name : 'Kanji test'}</h2>
        {next && <span className="badge">{testIn(next.date, new Date())}</span>}
      </div>
      <p className="muted small">Kanji lesson by lesson, as the test asks: readings, writing, look-alikes and meanings.</p>
      <a className="button button--primary button--wide" href={next ? hashFor('kanji-test', { test: next.id }) : '#/kanji-test'}>
        Practise kanji
      </a>
    </section>
  );
}
