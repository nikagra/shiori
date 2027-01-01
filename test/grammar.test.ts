import { describe, expect, it } from 'vitest';
import {
  comparedBy,
  familyPoints,
  grammarPoint,
  GRAMMAR_FAMILIES,
  GRAMMAR_POINTS,
  normalPattern,
  pointForPattern,
  searchGrammar,
  stateCounts,
  usedIn,
} from '../shared/grammar';
import { rubyText } from '../shared/furigana';
import { checkChapter, notePoint } from '../shared/reading';
import { grammarStates, setGrammarState } from '../worker/grammar';
import { createTestDb } from './d1';

const now = new Date('2027-01-01T22:00:00Z');
const families = new Set(GRAMMAR_FAMILIES.map((f) => f.id));
const ids = new Set(GRAMMAR_POINTS.map((p) => p.id));

describe('the grammar map', () => {
  it('has one id for each family and point, and every link leads somewhere', () => {
    expect(ids.size).toBe(GRAMMAR_POINTS.length);
    expect(families.size).toBe(GRAMMAR_FAMILIES.length);
    for (const id of ids) expect(families.has(id), `${id} is both a family and a point`).toBe(false);
    for (const p of GRAMMAR_POINTS) {
      expect(families.has(p.family), `${p.id}: family ${p.family}`).toBe(true);
      for (const f of p.also ?? []) expect(families.has(f) && f !== p.family, `${p.id}: also ${f}`).toBe(true);
      for (const f of p.forms) if (f.block) expect(ids.has(f.block) && f.block !== p.id, `${p.id}: block ${f.block}`).toBe(true);
      for (const c of p.compare ?? []) expect(ids.has(c.id) && c.id !== p.id, `${p.id}: compare ${c.id}`).toBe(true);
    }
  });

  it('builds a point on blocks, and uses every block of forms', () => {
    // A form of a verb, an adjective or a noun is a block some point is built on (but the two no N4 pattern builds on).
    const ends = ['v-caus-pass', 'v-imp'];
    for (const p of GRAMMAR_POINTS.filter((p) => ['verbs', 'i-adj', 'na-adj'].includes(p.family) && !ends.includes(p.id)))
      expect(usedIn(p.id).length, p.id).toBeGreaterThan(0);
  });

  it('gives every point a form, an example, and no family goes empty', () => {
    for (const p of GRAMMAR_POINTS) {
      expect(p.forms.length, p.id).toBeGreaterThan(0);
      expect(p.examples.length, p.id).toBeGreaterThan(0);
      expect(p.meaning && p.gist, p.id).toBeTruthy();
    }
    for (const f of GRAMMAR_FAMILIES) expect(familyPoints(f.id).own.length, f.id).toBeGreaterThan(0);
  });

  it('writes examples with a reading for every kanji, in brackets', () => {
    for (const p of GRAMMAR_POINTS)
      for (const e of p.examples) {
        expect(e.ja, p.id).toMatch(/[。？！]$/);
        // With no kanji known, every kanji in the sentence shows a reading.
        const bare = rubyText(e.ja, new Set())
          .filter((s) => !s.ruby)
          .map((s) => s.text)
          .join('');
        expect(bare, `${p.id}: ${e.ja}`).not.toMatch(/[\u3400-\u9fff]/);
      }
  });

  it('lists the points built on a block, and the points that compare with one', () => {
    const te = usedIn('v-te').map((p) => p.id);
    expect(te).toEqual(expect.arrayContaining(['te-kara', 'te-iru', 'temo-ii', 'kudasai', 'te-shimau']));
    expect(te).not.toContain('v-te');
    // ので names no comparison itself; から's note on it shows there too.
    expect(comparedBy('node').map((p) => p.id)).toContain('kara');
  });

  it('counts what you know and met at school', () => {
    const reasons = familyPoints('reasons').own;
    expect(stateCounts(reasons, { kara: 'known', node: 'school', 'te-kara': 'known' })).toEqual({ known: 1, school: 1, total: reasons.length });
  });
});

describe('finding a point', () => {
  it('normalises a pattern as it is looked up', () => {
    expect(normalPattern('～から')).toBe('から');
    expect(normalPattern('〜てから')).toBe('てから');
    expect(normalPattern('の (nominaliser)')).toBe('の');
  });

  it('finds the point a reading note’s pattern is, the meaning family first', () => {
    expect(pointForPattern('～から')?.id).toBe('kara');
    expect(pointForPattern('～からだ')?.id).toBe('kara');
    expect(pointForPattern('～ために')?.id).toBe('tameni');
    expect(pointForPattern('～ないために')?.id).toBe('tameni');
    expect(pointForPattern('～ことにした')?.id).toBe('koto-ni-suru');
    expect(pointForPattern('～てしまう')?.id).toBe('te-shimau');
    expect(pointForPattern('～の後')?.id).toBe('ato-de');
    // と alone is "when" (If and when), not the particle.
    expect(pointForPattern('～と')?.id).toBe('to-cond');
    expect(pointForPattern('である')).toBeNull();
    // A note in brackets tells two points apart; a bare particle is the particle.
    expect(pointForPattern('で (because)')?.id).toBe('te-reason');
    expect(pointForPattern('で')?.id).toBe('na-de');
    expect(pointForPattern('でも')?.id).toBe('demo');
    expect(pointForPattern('に')?.id).toBe('p-ni');
    expect(pointForPattern('が')?.id).toBe('p-wa-ga');
    expect(pointForPattern('の')?.id).toBe('p-no');
    expect(pointForPattern('の (nominaliser)')?.id).toBe('no-nominal');
    expect(pointForPattern('そうです (hearsay)')?.id).toBe('sou-hear');
    expect(pointForPattern('ＶてからＸ')).toBeNull();
    // A point a note names that the map no longer has falls back to its pattern.
    expect(notePoint({ pattern: '～から', level: 'N5', note: 'because', point: 'gone' })?.id).toBe('kara');
  });

  it('searches by pattern or by English', () => {
    expect(searchGrammar('ために')[0].id).toBe('tameni');
    expect(searchGrammar('てから')[0].id).toBe('te-kara');
    expect(searchGrammar('because').map((p) => p.id)).toEqual(expect.arrayContaining(['kara', 'node']));
    expect(searchGrammar('in order to')[0].id).toBe('tameni');
    expect(searchGrammar('')).toEqual([]);
    expect(searchGrammar('zzz')).toEqual([]);
    // By name and keys, in romaji, and nothing for punctuation alone.
    expect(searchGrammar('passive')[0].id).toBe('v-pass');
    expect(searchGrammar('causative')[0].id).toBe('v-caus');
    expect(searchGrammar('kara')[0].id).toBe('kara');
    expect(searchGrammar('??')).toEqual([]);
    expect(searchGrammar('ノデ')[0].id).toBe('node');
  });
});

describe('reading notes on the map', () => {
  const chapter = (grammar: unknown[]) => ({
    kind: 'manga',
    work: 'Test manga',
    volume: 1,
    chapter: 1,
    title: '',
    pages: [{ label: '1', bubbles: [{ text: '言[い]われた', translation: 'I was told.', words: [], grammar }] }],
  });

  it('takes a point a note names, and refuses one the map doesn’t have', () => {
    const ok = checkChapter(chapter([{ pattern: '言われた', level: 'N4', note: 'passive', point: 'v-pass' }]));
    expect(ok.problems).toEqual([]);
    const note = ok.chapter!.pages[0].bubbles[0].grammar[0];
    expect(note.point).toBe('v-pass');
    expect(notePoint(note)?.id).toBe('v-pass');
    expect(checkChapter(chapter([{ pattern: '言われた', level: 'N4', note: 'passive', point: 'nope' }])).problems[0]).toMatch(/point must be a point on the grammar map/);
    // Without one, the pattern finds it.
    expect(notePoint({ pattern: '～から', level: 'N5', note: 'because' })?.id).toBe('kara');
  });
});

describe('grammar states', () => {
  it('keeps a state per point, and forgets it for "not yet"', async () => {
    const db = createTestDb();
    expect(await grammarStates(db)).toEqual({});
    await setGrammarState(db, 'kara', 'school', now);
    expect(await setGrammarState(db, 'kara', 'known', now)).toEqual({ kara: 'known' });
    await setGrammarState(db, 'v-te', 'known', now);
    expect(await setGrammarState(db, 'kara', null, now)).toEqual({ 'v-te': 'known' });
    await expect(setGrammarState(db, 'nope', 'known', now)).rejects.toThrow(/no such grammar point/);
    await expect(setGrammarState(db, 'kara', 'maybe', now)).rejects.toThrow(/state must be/);
    // A family is a place on the map, not a point you can know.
    await expect(setGrammarState(db, 'reasons', 'known', now)).rejects.toThrow(/no such grammar point/);
    expect(grammarPoint('reasons')).toBeNull();
  });
});
