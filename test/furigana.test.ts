import { describe, expect, it } from 'vitest';
import { alignReading, furigana, hiddenKanji, knownKanjiSet, markLearning, rubyText, withoutReadings, hasReadings } from '../shared/furigana';

const n4 = knownKanjiSet({ kanjiLevel: 'n4', knownKanji: '', learningKanji: '' });

describe('alignReading', () => {
  it('lines readings up with kanji runs around okurigana', () => {
    expect(alignReading('食べ物', 'たべもの')).toEqual([
      { text: '食', reading: 'た' },
      { text: 'べ' },
      { text: '物', reading: 'もの' },
    ]);
    expect(alignReading('見知らぬ', 'みしらぬ')).toEqual([{ text: '見知', reading: 'みし' }, { text: 'らぬ' }]);
  });

  it('matches katakana in the written form against a hiragana reading', () => {
    expect(alignReading('三ヶ月', 'さんかげつ')).toEqual([{ text: '三ヶ月', reading: 'さんかげつ' }]);
    expect(alignReading('お茶', 'おちゃ')).toEqual([{ text: 'お' }, { text: '茶', reading: 'ちゃ' }]);
  });

  it('falls back to one reading over the whole word when the kana disagree', () => {
    expect(alignReading('取り扱い', 'とりあつかう')).toEqual([{ text: '取り扱い', reading: 'とりあつかう' }]);
  });
});

describe('furigana', () => {
  it('leaves words made of known kanji alone', () => {
    expect(furigana('時代', 'じだい', n4)).toEqual([{ text: '時代' }]);
    expect(furigana('夜明け', 'よあけ', n4)).toEqual([{ text: '夜明' }, { text: 'け' }]);
  });

  it('glosses only the runs that hold an unknown kanji', () => {
    expect(furigana('残酷', 'ざんこく', n4)).toEqual([{ text: '残酷', ruby: 'ざんこく' }]);
    expect(furigana('助ける', 'たすける', n4)).toEqual([{ text: '助', ruby: 'たす' }, { text: 'ける' }]);
  });

  it('respects extra known kanji and kanji still being learned', () => {
    const prefs = knownKanjiSet({ kanjiLevel: 'n4', knownKanji: '助', learningKanji: '夜' });
    expect(furigana('助ける', 'たすける', prefs)).toEqual([{ text: '助' }, { text: 'ける' }]);
    expect(furigana('夜明け', 'よあけ', prefs)).toEqual([{ text: '夜明', ruby: 'よあ' }, { text: 'け' }]);
  });
});

describe('furigana hints', () => {
  it('a hint reveals only the kanji that show no reading now', () => {
    expect(hiddenKanji('時代', 'じだい', n4)).toBe('時代');
    expect(hiddenKanji('助ける', 'たすける', n4)).toBe('');
    // 夜明 is all known; 残酷 already has furigana.
    expect(hiddenKanji('夜明け', 'よあけ', n4)).toBe('夜明');
    expect(hiddenKanji('残酷', 'ざんこく', n4)).toBe('');
  });

  it('moving kanji to still learning keeps them on the extra-known list, so taking them off brings them back', () => {
    const moved = markLearning({ kanjiLevel: 'n4', knownKanji: '誰必', learningKanji: '験' }, '必時');
    expect(moved).toEqual({ kanjiLevel: 'n4', knownKanji: '誰必', learningKanji: '験必時' });
    expect(knownKanjiSet(moved).has('必')).toBe(false);
    expect(knownKanjiSet({ ...moved, learningKanji: '験' }).has('必')).toBe(true);
  });

  it('lines up readings around the long-vowel mark', () => {
    expect(alignReading('ビール瓶', 'びーるびん')).toEqual([{ text: 'ビール' }, { text: '瓶', reading: 'びん' }]);
  });
});

describe('rubyText', () => {
  const known = new Set('日本行');
  it('puts a written reading over a run with an unknown kanji', () => {
    expect(rubyText('授業[じゅぎょう]が＿＿。', known)).toEqual([{ text: '授業', ruby: 'じゅぎょう' }, { text: 'が＿＿。' }]);
  });
  it('leaves known kanji plain and drops their brackets', () => {
    expect(rubyText('日本[にほん]に行[い]く', known)).toEqual([{ text: '日本' }, { text: 'に' }, { text: '行' }, { text: 'く' }]);
  });
  it('reads full-width brackets and one run at a time', () => {
    expect(rubyText('住［す］んで、行[い]き先[さき]', known)).toEqual([
      { text: '住', ruby: 'す' },
      { text: 'んで、' },
      { text: '行' },
      { text: 'き' },
      { text: '先', ruby: 'さき' },
    ]);
  });
  it('keeps text with no readings and brackets with no kanji before them as written', () => {
    expect(rubyText('ドアが＿＿。', known)).toEqual([{ text: 'ドアが＿＿。' }]);
    expect(rubyText('[note] 授業', known)).toEqual([{ text: '[note] 授業' }]);
    expect(rubyText('日本語[N5]と日本[注]', known)).toEqual([{ text: '日本語[N5]と日本[注]' }]);
  });
  it('strips readings and tells whether there are any', () => {
    expect(withoutReadings('授業[じゅぎょう]が始[はじ]まった')).toBe('授業が始まった');
    expect(hasReadings('授業[じゅぎょう]が')).toBe(true);
    expect(hasReadings('授業が')).toBe(false);
  });
});
