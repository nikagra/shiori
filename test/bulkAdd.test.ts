import { describe, expect, it } from 'vitest';
import { mapLimit, MAX_LINES, pairForLine, sameWord, wordLines, wordToAdd } from '../shared/bulkAdd';
import { defaultWord, type DictEntry } from '../shared/dictionary';

// 為る: usually written in kana. 掛ける and 懸ける: two spellings, one reading.
const suru: DictEntry = {
  seq: 1157170,
  common: true,
  kanji: [{ text: '為る' }],
  kana: [{ text: 'する', common: true }],
  senses: [{ pos: ['vs-i'], gloss: ['to do', 'to carry out', 'to perform'], misc: ['uk'] }],
};
const kakeru: DictEntry = {
  seq: 1207610,
  common: true,
  kanji: [{ text: '掛ける', common: true }, { text: '懸ける' }],
  kana: [{ text: 'かける', common: true }],
  senses: [{ pos: ['v1'], gloss: ['to hang up', 'to let hang'] }],
};
const chuusha: DictEntry = {
  seq: 1426160,
  common: true,
  kanji: [{ text: '駐車', common: true }],
  kana: [{ text: 'ちゅうしゃ', common: true }],
  senses: [{ pos: ['n', 'vs'], gloss: ['parking (a vehicle)'] }],
};

describe('the lines to look up', () => {
  it('takes one word per line, trimmed, without markers, blanks or repeats', () => {
    expect(wordLines(' 駐車\n\n1. 無休\n- むり\n・満車\r\n駐車 \nfull train\nFull Train')).toEqual({
      words: ['駐車', '無休', 'むり', '満車', 'full train'],
      rest: [],
    });
  });

  it('takes full-width and circled markers off, and leaves numbers and dashes that are part of the word', () => {
    expect(wordLines('１．犬\n1．猫\n１）夜\n①水\n1.5\n-san\n・本').words).toEqual(['犬', '猫', '夜', '水', '1.5', '-san', '本']);
  });

  it('stops at the most it looks up at once and says how many are left', () => {
    const text = Array.from({ length: MAX_LINES + 3 }, (_, i) => `word${i}`).join('\n');
    const { words, rest } = wordLines(text);
    expect(words).toHaveLength(MAX_LINES);
    expect(rest).toEqual([`word${MAX_LINES}`, `word${MAX_LINES + 1}`, `word${MAX_LINES + 2}`]);
  });

  it('has nothing to look up in empty text', () => {
    expect(wordLines(' \n \n')).toEqual({ words: [], rest: [] });
  });
});

describe('the word added for a line', () => {
  it('adds the main form with the dictionary meaning', () => {
    expect(wordToAdd(chuusha, 'ちゅうしゃ')).toEqual({ dictSeq: 1426160, kanji: '駐車', kana: 'ちゅうしゃ', coreMeaning: 'parking (a vehicle)' });
    expect(wordToAdd(chuusha, 'parking')).toMatchObject({ kanji: '駐車', kana: 'ちゅうしゃ' });
  });

  it('keeps the spelling you typed', () => {
    expect(pairForLine(kakeru, '懸ける')).toEqual(['懸ける', 'かける']);
    expect(pairForLine(kakeru, 'かける')).toEqual(['掛ける', 'かける']);
  });

  it('adds a word usually written in kana in kana, unless you typed its kanji', () => {
    expect(wordToAdd(suru, 'する')).toMatchObject({ kanji: null, kana: 'する' });
    expect(wordToAdd(suru, 'to do')).toMatchObject({ kanji: null, kana: 'する' });
    expect(wordToAdd(suru, '為る')).toMatchObject({ kanji: '為る', kana: 'する' });
  });

  it('defaults as adding one word from its entry does', () => {
    expect(defaultWord(suru, ['為る', 'する'])).toEqual({ kanji: '為る', kana: 'する', inKana: true, coreMeaning: 'to do, to carry out, to perform' });
  });

  it('knows the same word by its written form and reading', () => {
    expect(sameWord({ kanji: '駐車', kana: 'ちゅうしゃ' }, { kanji: '駐車', kana: 'ちゅうしゃ' })).toBe(true);
    expect(sameWord({ kanji: null, kana: 'する' }, { kanji: '為る', kana: 'する' })).toBe(false);
  });
});

describe('looking up a few at a time', () => {
  it('keeps the order and never runs more than the limit at once', async () => {
    let running = 0;
    let most = 0;
    const out = await mapLimit([5, 1, 4, 2, 3], 2, async (n) => {
      running++;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, n));
      running--;
      return n * 10;
    });
    expect(out).toEqual([50, 10, 40, 20, 30]);
    expect(most).toBe(2);
  });

  it('runs one at a time when asked for none', async () => {
    expect(await mapLimit([1, 2], 0, async (n) => n + 1)).toEqual([2, 3]);
  });

  it('does nothing for no items', async () => {
    expect(await mapLimit([], 4, async () => 1)).toEqual([]);
  });
});
