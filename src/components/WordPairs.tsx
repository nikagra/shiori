import { useEffect, useState } from 'react';
import { api } from '../api';
import { pairHref } from '../nav';
import type { PairRef } from '../../shared/pairs';

/**
 * The pairs a word is in, each in its order, as a link to the pair: on a
 * word's editor and its dictionary entry. Nothing shows when it's in none.
 */
export function WordPairs({ word }: { word: { seq: number | null; kanji: string | null; kana: string } }) {
  const [pairs, setPairs] = useState<PairRef[]>([]);
  useEffect(() => {
    let live = true;
    // Only a help beside the word: a failed lookup shows nothing rather than an error.
    api.pairsOfWord(word).then(
      (p) => live && setPairs(p),
      () => live && setPairs([]),
    );
    return () => {
      live = false;
    };
  }, [word.seq, word.kanji, word.kana]);
  if (!pairs.length) return null;
  return (
    <p className="small" data-testid="word-pairs">
      {pairs.length === 1 ? 'Pair' : 'Pairs'}:{' '}
      {pairs.map((p, i) => (
        <span key={p.id}>
          {i > 0 && ', '}
          <a href={pairHref(p.id)} lang="ja">
            {p.text}
          </a>
        </span>
      ))}
    </p>
  );
}
