import { useEffect, useState } from 'react';
import { api } from '../api';
import { BackLink, DangerButton, DangerZone, Notice, RubyText } from '../components/ui';
import { hasReadings } from '../../shared/furigana';
import { DictResults, DictSearchBox, useDictSearch } from '../components/DictSearch';
import { pairSetHref } from '../nav';
import { headPair } from '../../shared/dictionary';
import {
  BLANK,
  KIND_INFO,
  MAX_PAIR_TEXT,
  MAX_PAIR_WORD,
  MAX_SENTENCE,
  MAX_SENTENCES,
  PAIR_KINDS,
  PAIR_SIDES,
  pairText,
  type PairInput,
  type PairKind,
  type PairSentence,
  type PairSetSummary,
  type PairSide,
  type PairWord,
} from '../../shared/pairs';

// A pair's editor (#/pairs/3?set=1 opened from set 1, or #/pair-sets/1/new for a new pair in set 1):
// its two words in their order, found in the dictionary or typed, what kind of
// pair it is, a hook, the test sentences for each side and the sets it is in.

const EMPTY_WORD: PairWord = { kanji: null, kana: '', seq: null, meaning: '' };

/**
 * One side's word: found in the dictionary, then its spelling, kana and
 * meaning as you want them. Changing its spelling or kana makes it a word
 * typed by hand, no longer that entry; its meaning can change freely.
 */
function WordField({ label, word, onChange }: { label: string; word: PairWord; onChange: (w: PairWord) => void }) {
  const search = useDictSearch();
  const [finding, setFinding] = useState(!word.kana);
  return (
    <fieldset className="card stack stack--tight" aria-label={label}>
      <legend>{label}</legend>
      {finding ? (
        <>
          <DictSearchBox search={search} label={`Find the ${label.toLowerCase()} in the dictionary`} />
          <DictResults
            results={search.results}
            label={`${label}: dictionary results`}
            mineLabel={() => 'yours'}
            open={null}
            onOpen={(seq) => {
              const entry = search.results?.entries.find((e) => e.seq === seq);
              if (!entry) return;
              const [kanji, kana] = headPair(entry);
              // The first sense's first two meanings: a pair's meanings are short, to read side by side.
              onChange({ kanji: kanji ?? null, kana, seq: entry.seq, meaning: entry.senses[0]?.gloss.slice(0, 2).join(', ') ?? '' });
              setFinding(false);
            }}
            detail={() => null}
          />
          {word.kana && (
            <button type="button" className="link-button" onClick={() => setFinding(false)}>
              Keep {word.kanji ?? word.kana}
            </button>
          )}
        </>
      ) : (
        <>
          <div className="row row--between">
            <span className="muted small">{word.seq ? 'From the dictionary' : 'Typed by hand'}</span>
            <button type="button" className="link-button" onClick={() => setFinding(true)}>
              {word.seq ? 'Find another' : 'Find it in the dictionary'}
            </button>
          </div>
          <label className="stack stack--tight">
            <span className="small">Kanji</span>
            <input lang="ja" value={word.kanji ?? ''} maxLength={MAX_PAIR_WORD} onChange={(e) => onChange({ ...word, kanji: e.target.value || null, seq: null })} />
          </label>
          <label className="stack stack--tight">
            <span className="small">Kana</span>
            <input lang="ja" value={word.kana} maxLength={MAX_PAIR_WORD} onChange={(e) => onChange({ ...word, kana: e.target.value, seq: null })} />
          </label>
          <label className="stack stack--tight">
            <span className="small">Meaning</span>
            <input value={word.meaning} maxLength={MAX_PAIR_TEXT} onChange={(e) => onChange({ ...word, meaning: e.target.value })} />
          </label>
        </>
      )}
      {finding && !word.kana && (
        <button type="button" className="link-button" onClick={() => setFinding(false)}>
          Type it by hand
        </button>
      )}
    </fieldset>
  );
}

/** A side's test sentences: the sentence with ＿＿, a hint for the form, and the answer. */
function Sentences({ side, label, sentences, onChange }: { side: PairSide; label: string; sentences: PairSentence[]; onChange: (s: PairSentence[]) => void }) {
  const mine = sentences.map((s, i) => [s, i] as const).filter(([s]) => s.side === side);
  const set = (i: number, change: Partial<PairSentence>) => onChange(sentences.map((s, j) => (j === i ? { ...s, ...change } : s)));
  return (
    <section className="stack stack--tight" aria-label={`${label} sentences`}>
      <h3>{label}</h3>
      {mine.map(([s, i], n) => (
        <div key={i} className="stack stack--tight pair-sentence" data-testid="pair-sentence">
          <input
            lang="ja"
            aria-label={`${label} sentence ${n + 1}`}
            placeholder={`ドアが${BLANK}。`}
            value={s.sentence}
            maxLength={MAX_SENTENCE}
            onChange={(e) => set(i, { sentence: e.target.value })}
          />
          {hasReadings(s.sentence) && (
            <p className="small" data-testid="pair-sentence-preview">
              Preview:{' '}
              <span lang="ja">
                <RubyText text={s.sentence} />
              </span>
            </p>
          )}
          <div className="row">
            <input aria-label={`${label} hint ${n + 1}`} placeholder="Hint, e.g. was opened" value={s.hint ?? ''} maxLength={MAX_PAIR_TEXT} onChange={(e) => set(i, { hint: e.target.value || null })} />
            <input lang="ja" aria-label={`${label} answer ${n + 1}`} placeholder="Answer, e.g. 開いた" value={s.answer} maxLength={MAX_PAIR_WORD} onChange={(e) => set(i, { answer: e.target.value })} />
            <button type="button" className="link-button" aria-label={`Remove ${label.toLowerCase()} sentence ${n + 1}`} onClick={() => onChange(sentences.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        </div>
      ))}
      {mine.length < MAX_SENTENCES && (
        <button type="button" className="link-button" onClick={() => onChange([...sentences, { side, sentence: '', hint: null, answer: '' }])}>
          Add a {label.toLowerCase()} sentence
        </button>
      )}
    </section>
  );
}

/** Changes a pair (`id`, opened from set `setId`), or makes one in `setId`. */
export function PairEditor({ id, setId }: { id: number | null; setId: number | null }) {
  const [pair, setPair] = useState<PairInput | null>(
    id === null ? { kind: 'transitivity', first: EMPTY_WORD, second: EMPTY_WORD, hook: null, sentences: [], sets: setId ? [setId] : [] } : null,
  );
  const [sets, setSets] = useState<PairSetSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let stale = false;
    api.pairSets().then(setSets, (e: Error) => setError(e.message));
    // A second, late answer (the dev server asks twice) must not undo what you've typed since the first.
    if (id !== null)
      api.pair(id).then(
        ({ id: _, ...p }) => !stale && setPair(p),
        (e: Error) => !stale && setError(e.message),
      );
    return () => {
      stale = true;
    };
  }, [id]);

  /** Back to the set you came from, or the pair's first set. */
  const home = setId ?? pair?.sets[0] ?? null;
  const back = home ? <BackLink href={pairSetHref(home)}>{sets.find((s) => s.id === home)?.name ?? 'Set'}</BackLink> : <BackLink href="#/pairs">Pairs</BackLink>;
  if (!pair) return <div className="stack">{back}{error ? <Notice kind="error">{error}</Notice> : <p className="muted">Loading…</p>}</div>;

  const info = KIND_INFO[pair.kind];
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const saved = id === null ? await api.createPair(pair) : await api.updatePair(id, pair);
      window.location.hash = pairSetHref(home && saved.sets.includes(home) ? home : saved.sets[0]);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };
  return (
    <div className="stack">
      {back}
      <h1 lang="ja">{pair.first.kana && pair.second.kana ? pairText(pair) : id === null ? 'New pair' : 'Pair'}</h1>
      <label className="row row--between">
        <span>Kind</span>
        <select className="select--auto" aria-label="Kind of pair" value={pair.kind} onChange={(e) => setPair({ ...pair, kind: e.target.value as PairKind })}>
          {PAIR_KINDS.map((k) => (
            <option key={k} value={k}>
              {KIND_INFO[k].name}
            </option>
          ))}
        </select>
      </label>
      <p className="muted small">{info.order} The pair is learned as one item, in this order.</p>
      {PAIR_SIDES.map((side) => (
        <WordField key={side} label={info[side]} word={pair[side]} onChange={(w) => setPair({ ...pair, [side]: w })} />
      ))}
      <label className="stack stack--tight">
        <span>Memory hook</span>
        <textarea rows={2} value={pair.hook ?? ''} maxLength={MAX_PAIR_TEXT} onChange={(e) => setPair({ ...pair, hook: e.target.value || null })} />
      </label>

      <section className="stack stack--tight" aria-label="Test sentences">
        <h2>Test sentences</h2>
        <p className="muted small">
          As a test gives them: {BLANK} where the verb goes, a hint for the form wanted, and the answer in that form (日本に行く日を{BLANK} · decided ·
          決めた).
        </p>
        <p className="muted small">
          For furigana, put the reading in kana in brackets right after the kanji it reads: 授業[じゅぎょう]; with kana in between, one per kanji part: 行[い]き先[さき].
          It shows only over kanji you don't know yet (Settings › Furigana).
        </p>
        {PAIR_SIDES.map((side) => (
          <Sentences key={side} side={side} label={info[side]} sentences={pair.sentences} onChange={(s) => setPair({ ...pair, sentences: s })} />
        ))}
      </section>

      <fieldset className="stack stack--tight" aria-label="Sets">
        <legend>Sets</legend>
        {sets.map((s) => (
          <label key={s.id} className="row">
            <input
              type="checkbox"
              checked={pair.sets.includes(s.id)}
              onChange={(e) => setPair({ ...pair, sets: e.target.checked ? [...pair.sets, s.id] : pair.sets.filter((x) => x !== s.id) })}
            />
            {s.name}
          </label>
        ))}
      </fieldset>

      {error && <Notice kind="error">{error}</Notice>}
      <button type="button" className="button button--primary button--wide" disabled={saving || !pair.first.kana || !pair.second.kana || !pair.sets.length} onClick={save}>
        {id === null ? 'Add pair' : 'Save'}
      </button>

      {id !== null && (
        <DangerZone>
          <DangerButton
            confirm={`Delete ${pairText(pair)} from every set?`}
            onConfirm={() =>
              api.deletePair(id).then(
                () => {
                  window.location.hash = home ? pairSetHref(home) : '#/pairs';
                },
                (e: Error) => setError(e.message),
              )
            }
          >
            Delete pair
          </DangerButton>
        </DangerZone>
      )}
    </div>
  );
}
