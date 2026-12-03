import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api, type DictSearchResult, type DictStatus, type MyEntryWord } from '../api';
import { headPair, kanjiQuery, miscLabels, posLabel, rubyFor, shownForms, type DictEntry, type DictSense } from '../../shared/dictionary';
import { inflectionLine } from '../../shared/deinflect';
import { Notice, Written } from './ui';

// Searching the dictionary: the Dictionary screen and picking a word's
// entry (ListWords) share the search box and the results.

let statusLoad: Promise<DictStatus> | null = null;
/** The dictionary's state, loaded once per visit (it changes only when a load runs). */
export function useDictStatus(): DictStatus | null {
  const [status, setStatus] = useState<DictStatus | null>(null);
  useEffect(() => {
    statusLoad ??= api.dictStatus().catch((e) => {
      statusLoad = null;
      throw e;
    });
    let live = true;
    statusLoad.then(
      (s) => live && setStatus(s),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  return status;
}
/** Forgets the loaded state, after words were looked up. */
export const refreshDictStatus = () => {
  statusLoad = null;
};

/**
 * Looks up every word that has no dictionary entry yet, a batch per request
 * (each request stays small for the Worker). `onProgress` gets the words
 * still waiting. Returns how many were looked up and how many found an entry
 * (none looked up: the dictionary isn't loaded, or nothing was waiting).
 */
export async function lookUpAll(onProgress?: (remaining: number) => void): Promise<{ looked: number; matched: number }> {
  let looked = 0;
  let matched = 0;
  for (;;) {
    const r = await api.dictLookUp();
    looked += r.looked;
    matched += r.matched;
    onProgress?.(r.remaining);
    if (r.remaining <= 0 || r.looked === 0) break;
  }
  if (looked > 0) refreshDictStatus();
  return { looked, matched };
}

let background: Promise<unknown> | null = null;
/**
 * Once per visit, looks up words still waiting: words from before the
 * dictionary, and words with no match while it was still loading (it fills
 * night by night). Quiet: Settings › Dictionary shows the state.
 */
export function lookUpInBackground() {
  background ??= lookUpAll().catch(() => {
    background = null;
  });
}

export type SearchResults = DictSearchResult & { query: string };

/**
 * The last results, so coming Back to a search shows them at once. They are
 * fetched again all the same, since which words are yours may have changed
 * meanwhile.
 */
let lastResults: SearchResults | null = null;

/**
 * A dictionary search that runs when you ask (Enter, or Search), as on jisho
 * (Mikita, 2 Dec): typing only changes the box, and the results stay those
 * of the last search until the next one. `initial` is searched at once.
 */
export function useDictSearch(initial = '') {
  const [query, setQuery] = useState(initial);
  /** What was last searched for, and how many times: the same word searched again is fetched again. */
  const [searched, setSearched] = useState({ q: initial.trim(), n: 0 });
  const [results, setResults] = useState<SearchResults | null>(() => (lastResults && lastResults.query === initial.trim() ? lastResults : null));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const { q } = searched;
    // "構 #kanji" asks only for the kanji, which the Dictionary shows by itself.
    if (!q || kanjiQuery(q).only) {
      setResults(null);
      return;
    }
    if (lastResults?.query === q) setResults(lastResults);
    let live = true;
    api.dictSearch(q).then(
      (r) => {
        if (!live) return;
        setError(null);
        lastResults = { query: q, ...r };
        setResults(lastResults);
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [searched]);
  /** Searches for `text`, or for what's in the box. */
  const search = (text = query) => {
    setQuery(text);
    setSearched((s) => ({ q: text.trim(), n: s.n + 1 }));
  };
  return { query, setQuery, search, searched: searched.q, results, error };
}

/**
 * The search box, with a note while the dictionary is empty or still loading.
 * Enter (or Search) searches and selects the word, as on jisho, so the next
 * one types over it; with `autoFocus` the box also opens focused with its
 * text selected, coming Back from an entry too (Mikita, 16 Nov and 2 Dec).
 */
export function DictSearchBox({ search, label = 'Search the dictionary', autoFocus = false }: { search: ReturnType<typeof useDictSearch>; label?: string; autoFocus?: boolean }) {
  const status = useDictStatus();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!autoFocus) return;
    input.current?.focus();
    input.current?.select();
  }, []);
  return (
    <div className="stack stack--tight">
      {/* A form: Enter submits it (not the Enter that confirms a kanji conversion), and phones show a Search key. */}
      <form
        role="search"
        className="search-form"
        onSubmit={(e) => {
          e.preventDefault();
          search.search();
          input.current?.select();
        }}
      >
        <input
          ref={input}
          type="search"
          enterKeyHint="search"
          aria-label={label}
          placeholder="Kana, romaji, kanji or English"
          value={search.query}
          onChange={(e) => search.setQuery(e.target.value)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        <button type="submit" className="button">
          Search
        </button>
      </form>
      {status && status.loaded === 0 && <Notice kind="error">The dictionary isn't loaded yet. Settings › Dictionary says how to load it.</Notice>}
      {status && status.loaded > 0 && !status.complete && (
        <p className="muted small">The dictionary is still loading ({status.loaded} of {status.chunks} parts): common words are in, rarer ones may be missing.</p>
      )}
      {search.error && <Notice kind="error">{search.error}</Notice>}
    </div>
  );
}

/** The entry's main written form, with readings over its kanji. */
export function EntryHead({ entry }: { entry: DictEntry }) {
  const [kanji, kana] = headPair(entry);
  return <span className="word-row__written">{kanji ? <Written word={{ kanji, kana, furigana: rubyFor(entry, kanji, kana) }} /> : kana}</span>;
}

/** "to eat; to live on (e.g. a salary)": the first senses, short. */
export const sensesLine = (senses: DictSense[], max = 2) =>
  senses
    .slice(0, max)
    .map((s) => s.gloss.slice(0, 3).join(', '))
    .join('; ') + (senses.length > max ? '; …' : '');

/** Every sense of an entry, numbered, with its notes, and its part of speech where it changes. */
export function SenseList({ senses }: { senses: DictSense[] }) {
  return (
    <ol className="dict-senses">
      {senses.map((s, i) => {
        const pos = i > 0 && posLabel(senses[i - 1].pos) === posLabel(s.pos) ? '' : posLabel(s.pos);
        const notes = miscLabels(s);
        return (
          <li key={i}>
            {(pos || notes.length > 0) && <span className="dict-senses__pos">{[pos, ...notes].filter(Boolean).join(' · ')}</span>} {s.gloss.join(', ')}
            {s.info && <span className="muted"> ({s.info.join('; ')})</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** Other spellings worth knowing: written forms and readings beyond the first. */
export function otherForms(entry: DictEntry): string {
  const [kanji, kana] = headPair(entry);
  return [...shownForms(entry.kanji), ...shownForms(entry.kana)]
    .map((f) => f.text)
    .filter((t) => t !== kanji && t !== kana)
    .join('、');
}

/** How to show one result: as a link to its entry page, or opening in place with `detail` under it. */
type ResultMode =
  | { href: (entry: DictEntry) => string }
  | {
      open: number | null;
      onOpen: (seq: number | null) => void;
      /** What an opened result shows below its head. */
      detail: (entry: DictEntry) => ReactNode;
    };

/** Dictionary entries as a list (search results, or a kanji's words): each opens its entry, or opens in place. */
export function DictResults({
  results,
  mineLabel,
  label = 'Dictionary results',
  ...mode
}: {
  /** What to list: `query` is only for saying nothing was found. */
  results: SearchResults | null;
  /** The badge on a result you have already. */
  mineLabel: (mine: MyEntryWord) => string;
  label?: string;
} & ResultMode) {
  if (!results) return null;
  if (results.entries.length === 0) return <p className="muted">Nothing found for “{results.query}”.</p>;
  return (
    <ul className="word-list" aria-label={label}>
      {results.entries.map((e) => {
        const [kanji, kana] = headPair(e);
        const mine = results.mine.find((m) => m.dictSeq === e.seq);
        const inflection = results.inflections.find((i) => i.seq === e.seq);
        const opened = 'open' in mode && mode.open === e.seq;
        const head = (
          <>
            <span className="word-row__jp" lang="ja">
              <EntryHead entry={e} />
              {kanji && <span className="word-row__kana">{kana}</span>}
            </span>
            <span className="word-row__text">
              {inflection && (
                <span className="word-row__note" data-testid="dict-inflection">
                  {inflectionLine(inflection.form, inflection.base, inflection.reasons)}
                </span>
              )}
              <span className="word-row__meaning">{sensesLine(e.senses)}</span>
            </span>
            {mine ? <span className="badge badge--state-graduated">{mineLabel(mine)}</span> : e.common && <span className="badge">common</span>}
          </>
        );
        return (
          <li key={e.seq} className={`word-row${opened ? ' word-row--open' : ''}`} data-testid="dict-row">
            {'href' in mode ? (
              <a className="word-row__head" href={mode.href(e)}>
                {head}
              </a>
            ) : (
              <>
                <button type="button" className="word-row__head" aria-expanded={opened} onClick={() => mode.onOpen(opened ? null : e.seq)}>
                  {head}
                </button>
                {opened && mode.detail(e)}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
