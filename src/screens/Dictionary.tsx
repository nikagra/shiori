import { useEffect, useState } from 'react';
import { api, type MyEntryWord } from '../api';
import { DictResults, DictSearchBox, otherForms, SenseList, useDictSearch } from '../components/DictSearch';
import { AddToList } from '../components/AddToList';
import { WordLists } from '../components/WordLists';
import { WordPairs } from '../components/WordPairs';
import { WordParts } from '../components/HookEditor';
import { KanjiStrip, rememberKanji } from '../components/KanjiStrip';
import { BackLink, Notice, plural, SpeakButton, Written } from '../components/ui';
import { addManyHref, dictHref, entryHref, hashFor, wordHref, type DictContext } from '../nav';
import { usePlace } from '../components/DictSheet';
import { GrammarMatches } from '../components/Grammar';
import { headPair, kanjiQuery, rubyFor, usuallyKana, type DictEntry } from '../../shared/dictionary';
import { STATE_LABELS } from '../../shared/wordSearch';

// The dictionary on its own: look a word up, read its whole entry, and only
// then decide whether to add it (Mikita, 28 Oct). Inflected forms find their
// dictionary form (食べた: 食べる), and a compound's parts open their own
// entries. Routes: #/dict?q=…&list=… and #/dict/<JMdict number>?q=…&list=…,
// where q is what you searched for and list the list to add to.

/** The search. `list` is the list you came from, kept for adding. */
export function Dictionary({ q, list }: { q: string; list: number | null }) {
  const search = useDictSearch(q);
  const place = usePlace();
  // What you searched for stays in the address (or the sheet's place), so Back from an entry comes back to it.
  useEffect(() => place.replace(dictHref({ q: search.searched, list })), [search.searched, list]);
  const ctx: DictContext = { q: search.results?.query, list };
  // The kanji in what you searched for show above the words; with #kanji, only they do.
  const kanji = kanjiQuery(search.searched);

  return (
    <div className="stack">
      {list !== null && <BackToList list={list} />}
      <div className="row row--between">
        <h1>Dictionary</h1>
        <a href={addManyHref({ list })} className="button button--small">
          Add many words
        </a>
      </div>
      <DictSearchBox search={search} autoFocus />
      {!search.searched && (
        <p className="muted small">
          Type a word as you met it: <span lang="ja">食べた</span> finds <span lang="ja">食べる</span>. Open a result to read the whole entry and add it to a list. Add{' '}
          <code>#kanji</code> for only the kanji in what you type, or for kanji by reading: <span lang="ja">こう #kanji</span> or kou #kanji.
        </p>
      )}
      {kanji.kanji && <KanjiStrip text={kanji.kanji} />}
      {kanji.only ? (
        kanji.reading ? (
          <KanjiByReading key={kanji.reading} reading={kanji.reading} />
        ) : (
          !kanji.kanji && search.searched && <p className="muted">Type kanji or a reading to look up with #kanji, as in “構 #kanji” or “kou #kanji”.</p>
        )
      ) : (
        <>
          {search.searched && <GrammarMatches q={search.searched} />}
          <DictResults results={search.results} href={(e) => entryHref(e.seq, ctx)} mineLabel={(m) => (m.listName ? `in ${m.listName}` : 'yours')} />
        </>
      )}
    </div>
  );
}

/** Kanji read a reading (on or kun; kou #kanji), most used first. */
function KanjiByReading({ reading }: { reading: string }) {
  const [found, setFound] = useState<{ total: number; kanji: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.kanjiByReading(reading).then(
      ({ total, kanji }) => {
        rememberKanji(kanji);
        if (live) setFound({ total, kanji: kanji.map((e) => e.literal).join('') });
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [reading]);
  if (error) return <Notice kind="error">{error}</Notice>;
  if (found === null) return <p className="muted">Looking…</p>;
  if (!found.kanji) return <p className="muted">No kanji is read <span lang="ja">{reading}</span> (or the kanji aren’t loaded yet).</p>;
  const shown = [...found.kanji].length;
  return (
    <>
      <p className="muted small" data-testid="kanji-by-reading">
        {shown < found.total ? `The ${shown} most used of ${found.total} kanji` : plural(found.total, 'kanji', 'kanji')} read <span lang="ja">{reading}</span>
        {shown < found.total ? '.' : ', most used first.'}
      </p>
      <KanjiStrip text={found.kanji} label={`Kanji read ${reading}`} />
    </>
  );
}

/** The list you came from (its "Add a word" or "Add many"): back to it. */
export function BackToList({ list }: { list: number }) {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    api.lists().then(
      (ls) => setName(ls.find((l) => l.id === list)?.name ?? null),
      () => undefined,
    );
  }, [list]);
  return name ? (
    <BackLink href={hashFor(`lists/${list}`)}>{name}</BackLink>
  ) : null;
}

/**
 * Back one step: to the entry you came from (家庭菜園 from its part 菜園),
 * or from the first entry to the results. The results stay a tap away.
 */
function EntryBack({ ctx }: { ctx: DictContext }) {
  const from = ctx.from ?? [];
  const previous = from.at(-1);
  const [word, setWord] = useState<string | null>(null);
  useEffect(() => {
    setWord(null);
    if (previous === undefined) return;
    let live = true;
    api.dictEntry(previous).then(
      (r) => {
        const [kanji, kana] = headPair(r.entry);
        if (live) setWord(kanji ?? kana);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [previous]);
  const results = ctx.q ? <>Results for “{ctx.q}”</> : 'Dictionary';
  if (previous === undefined)
    return (
      <BackLink href={dictHref(ctx)}>{results}</BackLink>
    );
  return (
    <div className="row row--between">
      <BackLink href={entryHref(previous, { ...ctx, from: from.slice(0, -1) })} testId="entry-back">{word ? <span lang="ja">{word}</span> : 'Previous entry'}</BackLink>
      <a href={dictHref(ctx)} className="link-button">
        {results}
      </a>
    </div>
  );
}

/** One entry, laid out like jisho's word page, with where you have it or a way to add it. */
export function DictEntryPage({ seq, ctx }: { seq: number; ctx: DictContext }) {
  const [entry, setEntry] = useState<DictEntry | null>(null);
  const [mine, setMine] = useState<MyEntryWord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api.dictEntry(seq).then(
      (r) => {
        if (!live) return;
        setEntry(r.entry);
        setMine(r.mine);
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [seq]);

  const back = <EntryBack ctx={ctx} />;
  if (!entry) return <div className="stack">{back}{error ? <Notice kind="error">{error}</Notice> : <p className="muted">Loading…</p>}</div>;

  const [kanji, kana] = headPair(entry);
  const others = otherForms(entry);
  return (
    <div className="stack">
      {back}
      <section className="dict-entry stack stack--tight" aria-label="Entry">
        <div className="row">
          <h1 className="dict-entry__word" lang="ja" data-written={kanji ?? kana}>
            {kanji ? <Written word={{ kanji, kana, furigana: rubyFor(entry, kanji, kana) }} all kanjiLinks /> : kana}
          </h1>
          <SpeakButton text={kana} />
          {entry.common && <span className="badge">common</span>}
        </div>
        {(others || (kanji && usuallyKana(entry, kanji, kana))) && (
          <p className="small muted">
            {others && (
              <>
                Also <span lang="ja">{others}</span>
              </>
            )}
            {others && kanji && usuallyKana(entry, kanji, kana) && ' · '}
            {kanji && usuallyKana(entry, kanji, kana) && 'usually written in kana'}
          </p>
        )}
        <WordPairs word={{ seq, kanji: kanji ?? null, kana }} />
        {kanji && <WordParts word={{ kanji }} linkTo={(part) => entryHref(part, { ...ctx, from: [...(ctx.from ?? []), seq] })} />}
      </section>

      {kanji && <KanjiStrip text={kanji} label="Kanji in this word" />}

      <section className="stack stack--tight" aria-label="Meanings">
        <h2>Meanings</h2>
        <SenseList senses={entry.senses} />
      </section>

      {added && <Notice kind="success">{added}</Notice>}
      {listError && <Notice kind="error">{listError}</Notice>}
      {mine.length > 0 ? (
        <section className="card stack stack--tight" data-testid="dict-mine">
          {mine.map((m) => (
            <div key={m.id} className="stack stack--tight">
              <p>
                You have <span lang="ja">{m.kanji ?? m.kana}</span>, {STATE_LABELS[m.status].toLowerCase()}.{' '}
                {m.listId !== null && <a href={wordHref(m.listId, m.id)}>Open it{m.listName ? ` in ${m.listName}` : ''}</a>}
              </p>
              <WordLists wordId={m.id} onChange={(_, message) => setAdded(message)} onError={setListError} />
            </div>
          ))}
        </section>
      ) : adding ? (
        <section className="card stack stack--tight" aria-label="Add to a list">
          <h2>Add to a list</h2>
          <AddToList
            entry={entry}
            listId={ctx.list ?? null}
            onAdded={(word, message) => {
              setMine([word]);
              setAdded(message);
              setAdding(false);
            }}
          />
        </section>
      ) : (
        <button type="button" className="button button--primary button--wide" onClick={() => setAdding(true)}>
          Add to list
        </button>
      )}
    </div>
  );
}
