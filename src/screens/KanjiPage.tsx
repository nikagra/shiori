import { useEffect, useState } from 'react';
import { api, type KanjiPageData } from '../api';
import { DictResults } from '../components/DictSearch';
import { HookField } from '../components/HookEditor';
import { Notice, SpeakButton, Written } from '../components/ui';
import { dictHref, entryHref, kanjiHref, wordHref } from '../nav';
import { gradeLabel, KRAD_STAND_INS, kunReading, kunWord, radicalChar, type KanjiEntry } from '../../shared/kanjiEntry';
import { isKanji, N4_KANJI, N5_KANJI } from '../../shared/furigana';
import { STATE_LABELS } from '../../shared/wordSearch';

// A kanji's own page, like jisho's (#/kanji/構): what it means, how it's
// read and drawn, your words written with it first (they're your anchors),
// then dictionary words starting with it. Kanji are their own kind of entry,
// linked to words through the characters a word is written with (Mikita,
// 2 Dec).

/** Parts that are only parts (亻, 氵): no page to open. */
const PART_FORMS = new Set(Object.values(KRAD_STAND_INS));

/** "N4" when the kanji is on Shiori's N5 or N4 list (the lists furigana use). */
const levelOf = (literal: string) => (N5_KANJI.includes(literal) ? 'N5' : N4_KANJI.includes(literal) ? 'N4' : null);

export function KanjiPage({ literal }: { literal: string }) {
  const [data, setData] = useState<KanjiPageData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api.kanjiPage(literal).then(
      (d) => live && setData(d),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [literal]);

  const back = (
    <button type="button" className="link-button link-button--back" onClick={() => (history.length > 1 ? history.back() : (location.hash = dictHref()))}>
      ← Back
    </button>
  );
  if (!data) return <div className="stack">{back}{error ? <Notice kind="error">{error}</Notice> : <p className="muted">Loading…</p>}</div>;

  const { kanji } = data;
  const level = levelOf(literal);
  return (
    <div className="stack">
      {back}
      <section className="kanji-head" aria-label="Kanji">
        <h1 className="kanji-head__char" lang="ja">
          {literal}
        </h1>
        <div className="kanji-head__about stack stack--tight">
          {kanji ? <p className="kanji-head__meanings">{kanji.meanings.join(', ')}</p> : <Notice>This kanji isn't in the dictionary (or the kanji aren't loaded yet).</Notice>}
          {level && <span className="badge">{level}</span>}
        </div>
      </section>

      {kanji && <KanjiFacts kanji={kanji} />}

      <section className="card stack stack--tight" aria-label="Memory hook">
        <HookField
          label={
            <>
              Memory hook for <span lang="ja">{literal}</span>
            </>
          }
          hook={data.hook}
          placeholder="A picture made of its parts: 休, a person resting by a tree"
          save={async (hook) => {
            const saved = await api.setKanjiHook(literal, hook);
            setData((d) => d && { ...d, hook: saved.hook });
            return 'Saved.';
          }}
        />
      </section>

      <section className="stack stack--tight" aria-label="Your words">
        <h2>
          Your words with <span lang="ja">{literal}</span>
        </h2>
        {data.words.length === 0 ? (
          <p className="muted small">None of your words is written with it yet.</p>
        ) : (
          <ul className="word-list" data-testid="kanji-my-words">
            {data.words.map((w) => {
              const head = (
                <>
                  <span className="word-row__jp" lang="ja">
                    <span className="word-row__written">
                      <Written word={w} all />
                    </span>
                    <span className="word-row__kana">{w.kana}</span>
                  </span>
                  <span className="word-row__text">
                    <span className="word-row__meaning">{w.coreMeaning}</span>
                  </span>
                  <span className={`badge badge--state-${w.status}`}>
                    {w.listName ? `${w.listName} · ` : ''}
                    {STATE_LABELS[w.status].toLowerCase()}
                  </span>
                </>
              );
              return (
                <li key={w.id} className="word-row">
                  {w.listId !== null ? (
                    <a className="word-row__head" href={wordHref(w.listId, w.id)}>
                      {head}
                    </a>
                  ) : (
                    <div className="word-row__head">{head}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="stack stack--tight" aria-label="Dictionary words">
        <h2>
          Words starting with <span lang="ja">{literal}</span>
        </h2>
        {data.dictWords.length === 0 ? (
          <p className="muted small">None found in the dictionary.</p>
        ) : (
          <DictResults
            results={{ query: literal, entries: data.dictWords, inflections: [], mine: data.mine }}
            label="Words starting with it"
            href={(e) => entryHref(e.seq)}
            mineLabel={(m) => (m.listName ? `in ${m.listName}` : 'yours')}
          />
        )}
      </section>
    </div>
  );
}

/** Readings, strokes, radical, parts and how common it is, as on jisho. */
function KanjiFacts({ kanji }: { kanji: KanjiEntry }) {
  const radical = radicalChar(kanji.radical);
  const grade = gradeLabel(kanji.grade);
  const char = (c: string) =>
    isKanji(c) && c !== kanji.literal && !PART_FORMS.has(c) ? (
      <a key={c} href={kanjiHref(c)} lang="ja">
        {c}
      </a>
    ) : (
      <span key={c} lang="ja">
        {c}
      </span>
    );
  return (
    <section className="kanji-facts stack stack--tight" aria-label="Readings and parts">
      {kanji.kun.length > 0 && (
        <p className="kanji-facts__readings" data-testid="kanji-kun">
          <span className="kanji-facts__label">Kun</span>
          {kanji.kun.map((k) => (
            <span key={k} className="kanji-facts__reading">
              <a href={dictHref({ q: kunWord(kanji.literal, k) })} lang="ja">
                {k}
              </a>
              <SpeakButton text={kunReading(k)} label={`Play ${kunReading(k)}`} />
            </span>
          ))}
        </p>
      )}
      {kanji.on.length > 0 && (
        <p className="kanji-facts__readings" data-testid="kanji-on">
          <span className="kanji-facts__label">On</span>
          {kanji.on.map((k) => (
            <span key={k} className="kanji-facts__reading">
              <span lang="ja">{k}</span>
              <SpeakButton text={k} label={`Play ${k}`} />
            </span>
          ))}
        </p>
      )}
      <p className="small">
        <strong>{kanji.strokes}</strong> strokes
        {radical && (
          <>
            {' · '}radical {char(radical)} <span className="muted">(no. {kanji.radical})</span>
          </>
        )}
      </p>
      {kanji.parts && kanji.parts.length > 0 && (
        <p className="small kanji-facts__parts" data-testid="kanji-parts">
          Parts: {kanji.parts.map(char)}
        </p>
      )}
      {(grade || kanji.freq) && (
        <p className="small muted">
          {grade}
          {grade && kanji.freq && ' · '}
          {kanji.freq && `${kanji.freq} of the 2,500 kanji most used in newspapers`}
        </p>
      )}
    </section>
  );
}
