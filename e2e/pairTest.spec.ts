import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, resetDb, shot, slowSecond } from './helpers';

// A set's test practice in the school test's shape (pairs, phase 2b): five
// pairs, jidoushi left and tadoushi right, a sentence with a blank each.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

/** Six pairs of a class set, each with a sentence a side: [kanji, kana, sentence, hint, answer, answer in kana], jidoushi then tadoushi. */
const PAIRS = [
  ['決まる', 'きまる', '旅行の日が＿＿。', 'was decided', '決まった', 'きまった', '決める', 'きめる', '日本に行く日を＿＿。', 'decided', '決めた', 'きめた'],
  ['離れる', 'はなれる', '家族と＿＿住んでいます。', 'separated', '離れて', 'はなれて', '離す', 'はなす', '子どもの手を＿＿ください。', "don't let go", '離さないで', 'はなさないで'],
  ['開く', 'あく', 'ドアが＿＿。', 'opened', '開いた', 'あいた', '開ける', 'あける', '窓を＿＿。', 'please open', '開けてください', 'あけてください'],
  ['閉まる', 'しまる', '店が＿＿。', 'closes', '閉まる', 'しまる', '閉める', 'しめる', 'ドアを＿＿。', 'closed', '閉めた', 'しめた'],
  ['始まる', 'はじまる', '授業が＿＿。', 'started', '始まった', 'はじまった', '始める', 'はじめる', '仕事を＿＿。', 'will start', '始めます', 'はじめます'],
  ['集まる', 'あつまる', '人が＿＿。', 'gathered', '集まった', 'あつまった', '集める', 'あつめる', '切手を＿＿。', 'am collecting', '集めています', 'あつめています'],
] as const;

test('test practice: five pairs as the school sheet, checked at once, misses first next time', async ({ page, request }, testInfo) => {
  // Without the starting set, which has some of these pairs already.
  expect((await request.delete('/api/pair-sets/1')).ok()).toBeTruthy();
  const set = (await (await request.post('/api/pair-sets', { data: { name: 'L1・L2 自他動詞' } })).json()) as { id: number };
  /** By the sentence's words before its blank: the answer in kana, and the verb's dictionary form. */
  const kana = new Map<string, string>();
  const dictionary = new Map<string, string>();
  for (const [k1, r1, s1, h1, a1, ak1, k2, r2, s2, h2, a2, ak2] of PAIRS) {
    const r = await request.post('/api/pairs', {
      data: {
        kind: 'transitivity',
        first: { kanji: k1, kana: r1, seq: null, meaning: h1 },
        second: { kanji: k2, kana: r2, seq: null, meaning: h2 },
        hook: null,
        sentences: [
          { side: 'first', sentence: s1, hint: h1, answer: a1 },
          { side: 'second', sentence: s2, hint: h2, answer: a2 },
        ],
        sets: [set.id],
      },
    });
    expect(r.ok()).toBeTruthy();
    kana.set(s1.split('＿＿')[0], ak1).set(s2.split('＿＿')[0], ak2);
    dictionary.set(s1.split('＿＿')[0], r1).set(s2.split('＿＿')[0], r2);
  }

  await page.goto(`/#/pair-sets/${set.id}`);
  await page.getByTestId('pair-test-link').click();
  await expect(page).toHaveURL(new RegExp(`#/pair-sets/${set.id}/test$`));
  await expect(page.getByTestId('pair-test-about')).toHaveText('5 of the 6 pairs with a sentence on each side. Write each verb in the form the hint asks for. Not counted in review.');
  await expect(page.getByRole('columnheader')).toHaveText(['Jidoushi', 'Tadoushi']);
  const cells = page.getByTestId('pair-test-cell');
  await expect(cells).toHaveCount(10);

  // Every cell right but two: one in the dictionary form (unless that is the form asked), one left blank.
  const opening = (cell: number) => cells.nth(cell).locator('.pair-test__sentence').evaluate((el) => el.firstChild?.textContent ?? '');
  for (let i = 0; i < 10; i++) {
    const before = await opening(i);
    if (i === 1) continue;
    const typed = i === 0 ? dictionary.get(before)! : kana.get(before)!;
    await cells.nth(i).getByRole('textbox').fill(typed);
  }
  const firstIsDictionary = kana.get(await opening(0)) === dictionary.get(await opening(0));
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '189-pair-test');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('pair-test-score')).toHaveText(firstIsDictionary ? '9 of 10 right.' : '8 of 10 right.');
  if (!firstIsDictionary) await expect(cells.nth(0).getByTestId('pair-test-answer')).toContainText('Right verb, wrong form');
  await expect(cells.nth(1).getByTestId('pair-test-answer')).toBeVisible();
  // Each cell keeps its own sentence and what was written in it.
  for (let i = 2; i < 10; i++) {
    const cell = cells.nth(i);
    await expect(cell.getByTestId('pair-test-typed')).toHaveText(kana.get(await opening(i))!);
  }
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '190-pair-test-checked');

  // The pair missed comes first in the next sheet, and still after a reload (the answers were saved).
  const missedPair = await opening(0);
  await page.getByRole('button', { name: 'Another test' }).click();
  await expect(page.getByTestId('pair-test-score')).toHaveCount(0);
  expect(await opening(0)).toBe(missedPair);
  // Its boxes turn romaji into kana, as the first sheet's do.
  await cells.nth(9).getByRole('textbox').pressSequentially('kimeta');
  await expect(cells.nth(9).getByRole('textbox')).toHaveValue('きめた');
  await page.reload();
  await expect(cells).toHaveCount(10);
  expect(await opening(0)).toBe(missedPair);
  // Enter goes on to the next box.
  await cells.nth(0).getByRole('textbox').press('Enter');
  await expect(cells.nth(1).getByRole('textbox')).toBeFocused();
});

test('a set without test sentences says how to add them', async ({ page, request }) => {
  const set = (await (await request.post('/api/pair-sets', { data: { name: 'No sentences' } })).json()) as { id: number };
  await page.goto(`/#/pair-sets/${set.id}/test`);
  await expect(page.getByTestId('pair-test-empty')).toContainText('No pair here has a test sentence on each side yet.');
});

test('My pairs comes with a sentence a side for every pair', async ({ page }, testInfo) => {
  await page.goto('/#/pair-sets/1/test');
  await expect(page.getByTestId('pair-test-about')).toContainText('5 of the 53 pairs with a sentence on each side.');
  await expect(page.getByTestId('pair-test-cell')).toHaveCount(10);
  await expect(page.locator('.pair-test')).not.toContainText('[');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '193-my-pairs-test');
});

test('test sentences: readings in brackets show as furigana over kanji you do not know yet', async ({ page, request }, testInfo) => {
  expect((await request.delete('/api/pair-sets/1')).ok()).toBeTruthy();
  const set = (await (await request.post('/api/pair-sets', { data: { name: 'Furigana' } })).json()) as { id: number };
  const r = await request.post('/api/pairs', {
    data: {
      kind: 'transitivity',
      first: { kanji: '始まる', kana: 'はじまる', seq: null, meaning: 'start' },
      second: { kanji: '始める', kana: 'はじめる', seq: null, meaning: 'start (something)' },
      hook: null,
      sentences: [
        { side: 'first', sentence: '授業[じゅぎょう]が＿＿。', hint: 'started', answer: '始まった' },
        { side: 'second', sentence: '日本[にほん]で仕事を＿＿予定[よてい]です。', hint: 'will start', answer: '始める' },
      ],
      sets: [set.id],
    },
  });
  expect(r.ok()).toBeTruthy();
  const { id } = (await r.json()) as { id: number };

  // On the sheet: 授 and 予 aren't N5 or N4 kanji, so 授業 and 予定 (after the blank) get their readings; 日本 doesn't, and no bracket shows.
  await page.goto(`/#/pair-sets/${set.id}/test`);
  const cells = page.getByTestId('pair-test-cell');
  await expect(cells).toHaveCount(2);
  await expect(cells.nth(0).locator('ruby')).toHaveText('授業じゅぎょう');
  await expect(cells.nth(0).locator('rt')).toHaveText('じゅぎょう');
  await expect(cells.nth(1).locator('rt')).toHaveText(['よてい']);
  await expect(cells.nth(1).locator('.pair-test__sentence')).not.toContainText('[');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '191-pair-test-furigana');

  // On the group's notepad the sentences come with the verb filled in, readings and all.
  await page.goto(`/#/pair-sets/${set.id}/groups/1`);
  await expect(page.locator('rt')).toHaveText(['じゅぎょう', 'よてい']);
  await expect(page.locator('p', { hasText: '仕事を始める予定' })).toHaveCount(1);

  // In the editor, a preview shows how the sentence will look.
  // A second, late answer to the same load must not undo what you type (the dev server asks twice).
  const late = await slowSecond(page, `**/api/pairs/${id}`);
  await page.goto(`/#/pairs/${id}`);
  const preview = page.getByTestId('pair-sentence-preview');
  await expect(preview).toHaveCount(2);
  await expect(preview.first().locator('rt')).toHaveText('じゅぎょう');
  await page.getByRole('textbox', { name: 'Jidoushi sentence 1' }).fill('ドアが＿＿。');
  await expect(preview).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Jidoushi sentence 1' }).fill('洗濯[せんたく]が＿＿。');
  await expect(preview.first().locator('rt')).toHaveText('せんたく');
  await late.arrived;
  await expect(preview.first().locator('rt')).toHaveText('せんたく');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '192-pair-sentence-preview');
});
