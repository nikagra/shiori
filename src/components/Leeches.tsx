import type { Word } from '../api';

/** Leeches by name, each linking to its list's leeches, where it gets a new approach: "逆、生き残る". */
export function LeechLinks({ words }: { words: Pick<Word, 'id' | 'kanji' | 'kana' | 'listId'>[] }) {
  return (
    <>
      {words.map((w, i) => (
        <span key={w.id}>
          {i > 0 && '、'}
          <a href={w.listId === null ? '#/lists' : `#/lists/${w.listId}/leeches`} lang="ja">
            {w.kanji ?? w.kana}
          </a>
        </span>
      ))}
    </>
  );
}
