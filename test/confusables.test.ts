import { describe, expect, it } from 'vitest';
import { alikeFinder, neighbourFinder, okuriganaVariants, readingSwaps } from '../shared/confusables';
import { wrongOkurigana } from '../worker/dict';
import { createDictDb } from './d1';
import { testQuestions, type TestKanji, type TestWord } from '../shared/kanjiTest';

const kanji = (literal: string, on: string[], kun: string[], meanings: string[] = []) => ({ literal, on, kun, meanings });
const pool = [
  kanji('会', ['カイ'], ['あ.う'], ['meeting', 'meet']),
  kanji('合', ['ゴウ'], ['あ.う', 'あ.わせる'], ['fit']),
  kanji('開', ['カイ'], ['あ.く', 'ひら.く'], ['open']),
  kanji('場', ['ジョウ'], ['ば'], ['location', 'place']),
  kanji('所', ['ショ'], ['ところ'], ['place']),
  kanji('書', ['ショ'], ['か.く'], ['write']),
  kanji('火', ['カ'], ['ひ'], ['fire']),
  kanji('欠', ['ケツ'], ['か.く'], ['lack']),
];
const word = (kanji: string, kana: string, coreMeaning = 'x'): TestWord => ({ id: 1, kanji, kana, coreMeaning, furigana: null });
const finder = alikeFinder(pool);
const swaps = (w: TestWord, literal: string) => {
  const k = pool.find((p) => p.literal === literal)!;
  return readingSwaps(w, { literal, readings: [...k.on, ...k.kun] }, finder(k).sameReading);
};

describe('wrong choices a test could offer', () => {
  it('swap in a kanji that reads as this word reads it', () => {
    // 会う: 合 reads あ.う; 開 reads あ.く, which this word does not.
    expect(swaps(word('会う', 'あう'), '会')).toEqual(['合']);
    // 会社 reads カイ: 開.
    expect(swaps({ ...word('会社', 'かいしゃ'), furigana: [['会', 'かい'], ['社', 'しゃ']] }, '会')).toEqual(['開']);
    // 書く is か.く: 欠 too, but not 火, whose カ is an on reading.
    expect(swaps(word('書く', 'かく'), '書')).toEqual(['欠']);
    // Without furigana a compound does not say which kana are whose.
    expect(swaps(word('会社', 'かいしゃ'), '会')).toEqual([]);
  });

  it('find the kanji that mean the same', () => {
    expect(finder(pool[3]).sameMeaning).toEqual(['所']);
    expect(finder(pool[0]).sameMeaning).toEqual([]);
  });

  it('offer other words of yours that share a kanji, their okurigana alike', () => {
    const near = neighbourFinder([word('自動車', 'じどうしゃ'), word('自転車', 'じてんしゃ'), word('料理', 'りょうり'), word('会議', 'かいぎ'), word('降車', 'こうしゃ'), word('降る', 'ふる'), word('科目', 'かもく', 'subject'), word('理化', 'りか', 'science')]);
    expect(near(word('自転車', 'じてんしゃ'))).toEqual(['自動車']);
    expect(near(word('理科', 'りか', 'science'))).toEqual(['料理', '科目']);
    // 降車 is as long, but its second character is a kanji where this word has kana.
    expect(near(word('降る', 'ふる'))).toEqual([]);
  });

  const target = (literal: string, extra: Partial<TestKanji>): TestKanji => ({ literal, lesson: 1, meanings: [], readings: [], similar: [], ...extra });
  const choices = (w: TestWord, kanji: TestKanji[]) => {
    const [q] = testQuestions([w], kanji, new Set(['lookalike']), () => 0.5);
    if (q.kind !== 'lookalike') throw new Error('expected a look-alike question');
    return { target: q.target, choices: [...q.choices].sort() };
  };

  it('mix the kinds into three wrong spellings, drawn alike filling what is left', () => {
    // 合 is in the word already: no 合合.
    const place = target('場', { similar: ['合', '湯'], sameMeaning: ['所'] });
    expect(choices({ ...word('場合', 'ばあい'), neighbours: ['都合'] }, [place]).choices).toEqual(['場合', '所合', '湯合', '都合'].sort());
  });

  it('leave out a kanji that both reads and means the same', () => {
    const down = target('降', { readings: ['お.りる'], sameReading: [{ literal: '下', readings: ['お.りる'] }], sameMeaning: ['下'], similar: ['隆'] });
    expect(choices(word('降りる', 'おりる'), [down]).choices).toEqual(['降りる', '隆りる'].sort());
  });

  it('ask about the first kanji with a swap of its own, the other words with any', () => {
    const w = { ...word('場所', 'ばしょ'), neighbours: ['近所'] };
    expect(choices(w, [target('場', {}), target('所', { similar: ['斤'] })])).toEqual({ target: '所', choices: ['場所', '場斤', '近所'].sort() });
    expect(choices(w, [target('場', {}), target('所', {})])).toEqual({ target: '場', choices: ['場所', '近所'].sort() });
  });
});

describe('okurigana cut wrong', () => {
  it('moves a kana across the kanji’s edge', () => {
    expect(okuriganaVariants(word('明るい', 'あかるい'))).toEqual(['明かるい', '明い']);
    expect(okuriganaVariants(word('住む', 'すむ'))).toEqual([]);
    expect(okuriganaVariants(word('会社', 'かいしゃ'))).toEqual([]);
    // Every boundary, and no な or する taken for okurigana.
    expect(okuriganaVariants({ ...word('申し込む', 'もうしこむ'), furigana: [['申', 'もう'], ['し'], ['込', 'こ'], ['む']] })).toEqual(['申うし込む']);
    expect(okuriganaVariants(word('好きな', 'すきな'))).toEqual([]);
  });

  it('leaves out the spellings the dictionary accepts, not the ones it keeps only for searching', async () => {
    const dict = createDictDb();
    const add = async (seq: number, forms: { text: string; tags?: string[] }[], kana: string) => {
      const entry = { seq, common: true, kanji: forms, kana: [{ text: kana }], senses: [] };
      await dict.prepare('INSERT INTO entries (id, seq, data) VALUES (?, ?, ?)').bind(seq, seq, JSON.stringify(entry)).run();
      await dict.prepare('INSERT INTO entries_fts (rowid, forms, glosses, seq) VALUES (?, ?, ?, ?)').bind(seq, [...forms.map((f) => f.text), kana].join(' '), '', String(seq)).run();
    };
    await add(900001, [{ text: '終わる' }, { text: '終る' }], 'おわる');
    await add(900002, [{ text: '短い' }, { text: '短かい', tags: ['sK'] }], 'みじかい');
    await add(900003, [{ text: '集まる' }, { text: '集る', tags: ['io'] }], 'あつまる');
    expect(await wrongOkurigana(dict, [word('集まる', 'あつまる')])).toEqual([['集つまる', '集る']]);
    // Nothing until the dictionary is all there.
    expect(await wrongOkurigana(createDictDb(1000, 0), [word('集まる', 'あつまる')])).toEqual([[]]);
    expect(await wrongOkurigana(dict, [word('終わる', 'おわる'), word('短い', 'みじかい'), word('会社', 'かいしゃ')])).toEqual([[], ['短かい'], []]);
  });

  it('is offered among the look-alikes', () => {
    const kanji: TestKanji = { literal: '明', lesson: 1, meanings: [], readings: [], similar: [] };
    const [q] = testQuestions([{ ...word('明るい', 'あかるい'), misspellings: ['明かるい', '明い'] }], [kanji], new Set(['lookalike']), () => 0.5);
    expect(q.kind === 'lookalike' && [...q.choices].sort()).toEqual(['明い', '明かるい', '明るい'].sort());
  });
});
