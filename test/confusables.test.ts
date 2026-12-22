import { describe, expect, it } from 'vitest';
import { neighbourWords, readingSwaps, sameMeaningKanji, sameReadingKanji } from '../shared/confusables';
import { testQuestions, type TestKanji, type TestWord } from '../shared/kanjiTest';

const kanji = (literal: string, on: string[], kun: string[], meanings: string[] = []) => ({ literal, on, kun, meanings });
const pool = [
  kanji('会', ['カイ'], ['あ.う'], ['meeting', 'meet']),
  kanji('合', ['ゴウ'], ['あ.う', 'あ.わせる'], ['fit']),
  kanji('開', ['カイ'], ['あ.く', 'ひら.く'], ['open']),
  kanji('場', ['ジョウ'], ['ば'], ['location', 'place']),
  kanji('所', ['ショ'], ['ところ'], ['place']),
];
const word = (kanji: string, kana: string, coreMeaning = 'x'): TestWord => ({ id: 1, kanji, kana, coreMeaning, furigana: null });

describe('wrong choices a test could offer', () => {
  it('swap in a kanji that reads as this word reads it', () => {
    const same = sameReadingKanji(pool[0], pool);
    expect(same.map((s) => s.literal)).toEqual(['合', '開']);
    // 会う: 合 reads あ.う; 開 reads あ.く, which this word does not.
    expect(readingSwaps(word('会う', 'あう'), '会', same)).toEqual(['合']);
    // 会社 reads カイ: 開.
    expect(readingSwaps({ kanji: '会社', kana: 'かいしゃ', furigana: [['会', 'かい'], ['社', 'しゃ']] }, '会', same)).toEqual(['開']);
  });

  it('swap in a kanji that means the same', () => {
    expect(sameMeaningKanji(pool[3], pool)).toEqual(['所']);
    expect(sameMeaningKanji(pool[0], pool)).toEqual([]);
  });

  it('offer other words of yours that share a kanji, their okurigana alike', () => {
    const mine = [word('自動車', 'じどうしゃ'), word('自転車', 'じてんしゃ'), word('料理', 'りょうり'), word('会議', 'かいぎ'), word('降る', 'ふる'), word('降りる', 'おりる')];
    expect(neighbourWords(word('自転車', 'じてんしゃ'), mine)).toEqual(['自動車']);
    expect(neighbourWords(word('理科', 'りか'), mine)).toEqual(['料理']);
    expect(neighbourWords(word('降る', 'ふる'), mine)).toEqual([]);
  });

  it('mix the kinds into three wrong spellings', () => {
    const target: TestKanji = { literal: '場', lesson: 1, meanings: [], readings: [], similar: ['湯', '揚', '陽'], sameMeaning: ['所'], sameReading: [] };
    const [q] = testQuestions([{ ...word('場合', 'ばあい'), neighbours: ['都合'] }], [target], new Set(['lookalike']), () => 0.5);
    if (q.kind !== 'lookalike') throw new Error('expected a look-alike question');
    expect(q.choices).toHaveLength(4);
    expect(q.choices).toEqual(expect.arrayContaining(['場合', '都合', '所合']));
  });
});
