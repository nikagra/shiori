import { useEffect, useState } from 'react';
import { api } from '../api';
import { testIn, type KanjiTestSettings } from '../../shared/kanjiTest';

// The way into kanji test practice (#/kanji-test): on Practise always, on
// Home while a test date is coming up, with how many days are left.

export function KanjiTestCard({ onlyBeforeTest = false }: { onlyBeforeTest?: boolean }) {
  const [settings, setSettings] = useState<KanjiTestSettings | null>(null);
  useEffect(() => {
    // Only a way in: when it can't load, the card isn't shown.
    api.kanjiTestSettings().then(setSettings, () => undefined);
  }, []);
  if (!settings) return null;
  const countdown = testIn(settings.date, new Date());
  if (onlyBeforeTest && !countdown) return null;
  return (
    <section className="card stack stack--tight" aria-label="Kanji test" data-testid="kanji-test-card">
      <div className="row row--between">
        <h2>Kanji test</h2>
        {countdown && <span className="badge">{countdown}</span>}
      </div>
      <p className="muted small">The class’s N4 kanji, lesson by lesson: readings, writing, look-alikes and meanings.</p>
      <a className="button button--primary button--wide" href="#/kanji-test">
        Practise kanji
      </a>
    </section>
  );
}
