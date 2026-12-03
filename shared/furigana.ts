import { toHiragana } from 'wanakana';
import type { KanjiEntry } from './kanjiEntry';

// Furigana only where it helps: over runs of kanji that hold a kanji you
// don't know yet. "Known" starts from the JLPT lists and can be adjusted.

// Common JLPT N5 and N4 kanji lists (the JLPT publishes no official list).
export const N5_KANJI =
  '日一国人年大十二本中長出三時行見月後前生五間上東四今金九入学高円子外八六下来気小七山話女北午百書先名川千水半男西電校語土木聞食車何南万毎白天母火右読友左休父雨';
export const N4_KANJI =
  '会同事自社発者地業方新場員立開手力問代明動京目通言理体田主題意不作用度強公持野以思家世多正安院心界教文元重近考画海売知道集別物使品計死特私始朝運終台広住真有口少町料工建空急止送切転研足究楽起着店病質待試族銀早映親験英医仕去味写字答夜音注帰古歌買悪図週室歩風紙黒花春赤青館屋色走秋夏習駅洋旅服夕借曜飲肉貸堂鳥飯勉冬昼茶弟牛魚兄犬妹姉漢';

export type KanjiLevel = 'none' | 'n5' | 'n4';

export interface FuriganaPrefs {
  /** Kanji up to this level count as known. */
  kanjiLevel: KanjiLevel;
  /** Extra kanji you know beyond the level. */
  knownKanji: string;
  /** Kanji that always get furigana, even within the level. */
  learningKanji: string;
}

export interface Segment {
  text: string;
  /** Set on a run of kanji whose reading should be shown above it. */
  ruby?: string;
}

const KANJI = /[\p{Script=Han}々〆ヶ]/u;
export const isKanji = (ch: string) => KANJI.test(ch);

/** A kanji with an entry of its own: not 々, 〆 or ヶ, which only repeat or shorten (人々, 一ヶ月). */
export const isKanjiCharacter = (ch: string) => isKanji(ch) && !'々〆ヶ'.includes(ch);
/** Each kanji with an entry of its own in `text`, once, in order. */
export const kanjiCharacters = (text: string) => [...new Set([...text].filter(isKanjiCharacter))];

export const DEFAULT_PREFS: FuriganaPrefs = { kanjiLevel: 'n4', knownKanji: '', learningKanji: '' };

/**
 * Peeking at furigana for a kanji you're meant to know counts against it.
 * After this many peeks it moves to "still learning" and gets furigana again.
 * One peek can be a slip; two say the reading isn't there yet.
 */
export const HINTS_TO_LEARNING = 2;

export function knownKanjiSet(prefs: FuriganaPrefs): Set<string> {
  const base = prefs.kanjiLevel === 'n4' ? N5_KANJI + N4_KANJI : prefs.kanjiLevel === 'n5' ? N5_KANJI : '';
  const known = new Set([...base, ...prefs.knownKanji].filter(isKanji));
  for (const ch of prefs.learningKanji) known.delete(ch);
  return known;
}

/** The kanji in a string, each once, in order. */
export const uniqueKanji = (text: string) => [...new Set([...text].filter(isKanji))].join('');

/**
 * Moves kanji to "still learning". They stay on the extra-known list (learning
 * wins while both hold them), so taking them off the learning list makes them
 * known again.
 */
export function markLearning(prefs: FuriganaPrefs, kanji: string): FuriganaPrefs {
  return { ...prefs, learningKanji: uniqueKanji(prefs.learningKanji + kanji) };
}

/** Splits the written form into kanji and kana runs. */
function runs(written: string): { text: string; kanji: boolean }[] {
  const out: { text: string; kanji: boolean }[] = [];
  for (const ch of written) {
    const kanji = isKanji(ch);
    const last = out[out.length - 1];
    if (last && last.kanji === kanji) last.text += ch;
    else out.push({ text: ch, kanji });
  }
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Lines the reading up with the written form: 食べ物/たべもの → 食(た) べ 物(もの).
 * Falls back to one reading over the whole word when the kana don't line up.
 */
export function alignReading(written: string, reading: string): { text: string; reading?: string }[] {
  const parts = runs(written);
  if (!parts.some((p) => p.kanji)) return [{ text: written }];
  // ー stays ー on both sides, so ビール瓶 lines up with びーるびん.
  const hira = (s: string) => toHiragana(s, { convertLongVowelMark: false });
  const pattern = parts.map((p) => (p.kanji ? '(.+?)' : escape(hira(p.text)))).join('');
  const match = new RegExp(`^${pattern}$`).exec(hira(reading));
  if (!match) return [{ text: written, reading }];
  let group = 1;
  return parts.map((p) => (p.kanji ? { text: p.text, reading: match[group++] } : { text: p.text }));
}

/** A reading per kanji from the dictionary (JmdictFurigana): [text, reading] parts that spell the written form. */
export type Ruby = [text: string, reading?: string];

/**
 * The reading lined up with the written form: the dictionary's reading per
 * kanji when it has one that spells this word (冬眠 → 冬(とう) 眠(みん)),
 * otherwise lined up around the okurigana by alignReading.
 */
export function readingParts(written: string, reading: string, ruby?: Ruby[] | null): { text: string; reading?: string }[] {
  if (ruby?.length && ruby.map((r) => r[0]).join('') === written) return ruby.map(([text, r]) => (r ? { text, reading: r } : { text }));
  return alignReading(written, reading);
}

/** The written form split into segments, with furigana over runs that hold an unknown kanji. */
export function furigana(written: string, reading: string, known: Set<string>, ruby?: Ruby[] | null): Segment[] {
  return readingParts(written, reading, ruby).map(({ text, reading }) =>
    reading !== undefined && [...text].some((ch) => isKanji(ch) && !known.has(ch)) ? { text, ruby: reading } : { text },
  );
}

/**
 * The kanji a furigana hint would reveal: those in runs that show no reading
 * now, because you're meant to know every kanji in them.
 */
export function hiddenKanji(written: string, reading: string, known: Set<string>, ruby?: Ruby[] | null): string {
  return uniqueKanji(
    furigana(written, reading, known, ruby)
      .filter((s) => s.ruby === undefined)
      .map((s) => s.text)
      .join(''),
  );
}

// ---------------------------------------------------------------- kanji readings in a word

/** A kanji's reading in a word, and the kana written after it (明 in 夜明け: あ, then け). */
export interface ReadingInWord {
  reading: string;
  after: string;
}

/** Each kanji's reading in a word, where the word's reading lines up with it alone (閉館: 閉 へい, 館 かん). */
export function readingsInWord(written: string, word: { kana: string; furigana?: Ruby[] | null }): Record<string, ReadingInWord> {
  const out: Record<string, ReadingInWord> = {};
  const parts = readingParts(written, word.kana, word.furigana);
  parts.forEach(({ text, reading }, i) => {
    if (!reading || [...text].length !== 1 || !isKanji(text)) return;
    const next = parts[i + 1];
    out[text] = { reading, after: next && ![...next.text].some(isKanji) ? next.text : '' };
  });
  return out;
}

/**
 * The readings a strip shows: the one this word uses first (へい for 閉 in 閉館,
 * あ.け for 明 in 夜明け), marked, then a couple of kun and on readings each,
 * so an on reading isn't crowded out by four kun ones.
 */
export function stripReadings(entry: KanjiEntry, inWord?: ReadingInWord): { text: string; used: boolean }[] {
  const hira = (r: string) => toHiragana(r, { passRomaji: true });
  const all = [...entry.kun.slice(0, 2), ...entry.on.slice(0, 2)];
  if (!inWord) return all.map((text) => ({ text, used: false }));
  const { reading, after } = inWord;
  const kunParts = (r: string) => hira(r.replace(/^-|-$/g, '')).split('.');
  const match =
    entry.on.find((r) => hira(r) === reading) ??
    // A kun reading whose okurigana is what the word writes after the kanji, then one with the same stem.
    entry.kun.find((r) => {
      const [stem, okurigana = ''] = kunParts(r);
      return stem === reading && okurigana !== '' && after.startsWith(okurigana);
    }) ??
    entry.kun.find((r) => kunParts(r)[0] === reading && (kunParts(r)[1] ?? '') === '') ??
    entry.kun.find((r) => kunParts(r)[0] === reading);
  const used = { text: match ?? reading, used: true };
  return [used, ...all.filter((r) => r !== match).slice(0, 3).map((text) => ({ text, used: false }))];
}
