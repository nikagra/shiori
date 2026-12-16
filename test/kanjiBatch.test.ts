import { describe, expect, it } from 'vitest';
import { checkQuestions, usedReadings } from '../shared/kanjiCourse';
import type { TestKanji, TestWord } from '../shared/kanjiTest';
import { parseRenshuuExport } from '../shared/renshuu';
import * as repo from '../worker/db';
import * as courses from '../worker/kanjiCourses';
import { batchData } from '../worker/kanjiBatch';
import { createDictDb, createTestDb } from './d1';

const now = new Date('2026-12-09T10:00:00Z');

describe('the readings a lesson’s words use', () => {
  const school = { literal: '学', on: ['ガク'], kun: ['まな.ぶ'] };
  it('go by the word’s furigana, a sound change at the join included', () => {
    const word = (kanji: string, kana: string, furigana: TestWord['furigana'] = null) => ({ kanji, kana, furigana });
    expect(usedReadings(school, [word('学校', 'がっこう', [['学', 'がっ'], ['校', 'こう']])])).toEqual(['ガク']);
    expect(usedReadings(school, [word('学ぶ', 'まなぶ', [['学', 'まな'], ['ぶ']])])).toEqual(['まな.ぶ']);
    // Without furigana, by the reading in the word's kana.
    expect(usedReadings(school, [word('学ぶ', 'まなぶ')])).toEqual(['まな.ぶ']);
    // The whole word, not just its start (明るい is あか.るい, not あ.ける), and よ inside よる is よる.
    const bright = { literal: '明', on: ['メイ'], kun: ['あ.かり', 'あか.るい', 'あ.ける'] };
    expect(usedReadings(bright, [word('明るい', 'あかるい')])).toEqual(['あか.るい']);
    expect(usedReadings({ literal: '夜', on: ['ヤ'], kun: ['よ', 'よる'] }, [word('夜', 'よる')])).toEqual(['よる']);
    // Readings sharing a stem: the kana after the kanji tells which (夜明け: 明 あ, then け).
    const akeru = { literal: '明', on: ['メイ'], kun: ['あ.かり', 'あか.るい', 'あ.ける', '-あ.け', 'あ.く', 'あ.かす'] };
    expect(usedReadings(akeru, [word('夜明け', 'よあけ', [['夜', 'よ'], ['明', 'あ'], ['け']])])).toEqual(['あ.ける']);
    expect(usedReadings(akeru, [word('明るい', 'あかるい', [['明', 'あか'], ['るい']])])).toEqual(['あか.るい']);
    // Without furigana, a bent verb or adjective still counts (好き: す.く, 休み: やす.む), and affixes don't (日課: not -か).
    expect(usedReadings({ literal: '好', on: ['コウ'], kun: ['この.む', 'す.く'] }, [word('好き', 'すき')])).toEqual(['す.く']);
    expect(usedReadings({ literal: '休', on: ['キュウ'], kun: ['やす.む', 'やす.まる'] }, [word('休み', 'やすみ')])).toEqual(['やす.む']);
    expect(usedReadings({ literal: '日', on: ['ニチ', 'ジツ'], kun: ['ひ', '-び', '-か'] }, [word('日課', 'にっか')])).toEqual([]);
    // An exact match doesn't bring in readings that only start alike (上: うえ, not うわ).
    const up = { literal: '上', on: ['ジョウ'], kun: ['うえ', 'うわ-', 'あ.げる'] };
    expect(usedReadings(up, [word('上', 'うえ', [['上', 'うえ']])])).toEqual(['うえ']);
    // A voiced start: 紙 in 手紙 (がみ) is かみ; 本 in 一本 (ぽん) is ホン.
    expect(usedReadings({ literal: '紙', on: ['シ'], kun: ['かみ'] }, [word('手紙', 'てがみ', [['手', 'て'], ['紙', 'がみ']])])).toEqual(['かみ']);
    expect(usedReadings({ literal: '本', on: ['ホン'], kun: ['もと'] }, [word('一本', 'いっぽん', [['一', 'いっ'], ['本', 'ぽん']])])).toEqual(['ホン']);
    // Words without the kanji say nothing about it.
    expect(usedReadings(school, [word('本', 'ほん')])).toEqual([]);
  });
});

describe('a batch’s check', () => {
  const kanji = (literal: string, similar: string[] = []): TestKanji => ({ literal, lesson: 1, meanings: ['m'], readings: [], similar });
  const word = (id: number, written: string): TestWord => ({ id, kanji: written, kana: 'か', coreMeaning: 'w', furigana: null });
  it('asks two words a kanji, each read, written and among look-alikes, and the meaning of a kanji no word asks about', () => {
    const qs = checkQuestions([word(1, '朝'), word(2, '朝日'), word(3, '毎朝')], [kanji('朝', ['潮']), kanji('昼')], () => 0.5);
    expect(qs.map((q) => q.key).sort()).toEqual(['lookalike:1', 'lookalike:2', 'meaning:昼', 'reading:1', 'reading:2', 'writing:1', 'writing:2']);
  });

  it('counts a word picked for one kanji toward the next', () => {
    const qs = checkQuestions([word(1, '朝昼'), word(2, '昼朝'), word(3, '昼')], [kanji('朝'), kanji('昼')], () => 0.5);
    expect(new Set(qs.flatMap((q) => ('word' in q ? [q.word.id] : [])))).toEqual(new Set([1, 2]));
  });
});

describe('a batch to learn', () => {
  it('has its kanji, the lesson’s words with them, and what’s introduced', async () => {
    const db = createTestDb();
    const vocab = await repo.createList(db, 'Sakura Kanji Vocab', now);
    const other = await repo.createList(db, 'Manga words', now);
    await repo.importWords(db, parseRenshuuExport('夜/よる - night\n昼ご飯/ひるごはん - lunch\n今夜/こんや - tonight').words, vocab.id, now);
    await repo.importWords(db, parseRenshuuExport('夜中/よなか - midnight').words, other.id, now);
    const [sakura] = await courses.listCourses(db);
    await courses.updateCourse(db, sakura.id, { listId: vocab.id }, now);
    const l10 = sakura.lessons.find((l) => l.label === '10')!;
    const l2 = sakura.lessons.find((l) => l.label === '2')!;
    const id = async (kana: string) => (await repo.wordsWithKanji(db, '夜')).find((w) => w.kana === kana)!.id;
    // 夜中 from another list is linked to L10; 今夜 to another lesson (made up for the test), so it isn't this lesson's.
    await courses.linkWords(db, [{ lessonId: l10.id, wordId: await id('よなか') }], now);
    await courses.updateLesson(db, l2.id, { kanji: l2.kanji + '今' }, now);
    await courses.linkWords(db, [{ lessonId: l2.id, wordId: await id('こんや') }], now);
    await repo.setKanjiHook(db, '夜', 'a person under the moon', now);

    const batch = await batchData(db, createDictDb(), l10.id, 1);
    expect(batch.number).toBe(1);
    expect(batch.batches).toBe(3);
    expect(batch.lesson.label).toBe('10');
    expect(batch.kanji.map((k) => k.literal)).toEqual(['朝', '昼', '夜']);
    expect(batch.words.map((w) => w.kanji)).toEqual(['夜', '昼ご飯', '夜中']);
    const yoru = batch.kanji[2];
    expect(yoru.hook).toBe('a person under the moon');
    expect(yoru.introduced).toBe(false);
    expect(yoru.entry?.meanings).toEqual(['night', 'evening']);
    expect(yoru.used).toContain('よる');
    await expect(batchData(db, createDictDb(), l10.id, 4)).rejects.toThrow('no such batch');

    // Introduced once the check is through (or "I know these"); the first date stays, and it can be undone.
    await repo.setKanjiIntroduced(db, ['朝', '昼', '夜'], true, now);
    await repo.setKanjiIntroduced(db, ['夜'], true, new Date('2026-12-10T10:00:00Z'));
    const row = await db.prepare("SELECT introduced_at, hook FROM kanji WHERE literal = '夜'").first<{ introduced_at: string; hook: string }>();
    expect(row).toEqual({ introduced_at: now.toISOString(), hook: 'a person under the moon' });
    expect((await courses.listCourses(db))[0].lessons.find((l) => l.id === l10.id)!.introduced).toBe(3);
    expect((await courses.getLesson(db, l10.id)).introducedKanji).toBe('朝昼夜');
    expect((await batchData(db, createDictDb(), l10.id, 1)).kanji.every((k) => k.introduced)).toBe(true);
    await repo.setKanjiIntroduced(db, ['昼'], false, now);
    expect((await courses.getLesson(db, l10.id)).introducedKanji).toBe('朝夜');
    await expect(repo.setKanjiIntroduced(db, [], true, now)).rejects.toThrow('1–200 kanji');
    await expect(repo.setKanjiIntroduced(db, ['夜'], 'yes', now)).rejects.toThrow('true or false');
  });
});
