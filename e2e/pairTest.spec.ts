import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, resetDb, shot } from './helpers';

// A set's test practice in the school test's shape (pairs, phase 2b): five
// pairs, jidoushi left and tadoushi right, a sentence with a blank each.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

/** Six pairs of a class set, each with a sentence a side: [jidoushi, tadoushi, its sentence, hint, answer, answer in kana] a side. */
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
  const kana = new Map<string, string>();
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
  }

  await page.goto(`/#/pair-sets/${set.id}`);
  await page.getByTestId('pair-test-link').click();
  await expect(page).toHaveURL(new RegExp(`#/pair-sets/${set.id}/test$`));
  await expect(page.getByTestId('pair-test-about')).toContainText('5 of the 6 pairs with sentences');
  await expect(page.getByRole('columnheader')).toHaveText(['Jidoushi', 'Tadoushi']);
  const cells = page.getByTestId('pair-test-cell');
  await expect(cells).toHaveCount(10);

  // Every cell right but two: one in the dictionary form, one blank.
  for (let i = 0; i < 10; i++) {
    const cell = cells.nth(i);
    const before = (await cell.locator('.pair-test__sentence').evaluate((el) => el.firstChild?.textContent ?? ''));
    const answer = kana.get(before)!;
    if (i === 0) await cell.getByRole('textbox').fill(answer === 'きまった' ? 'きまる' : 'xx');
    else if (i === 1) continue;
    else await cell.getByRole('textbox').fill(answer);
  }
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '189-pair-test');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('pair-test-score')).toHaveText('8 of 10 right.');
  await expect(cells.nth(1).getByTestId('pair-test-answer')).toBeVisible();
  // Each cell keeps its own sentence and what was written in it.
  for (let i = 2; i < 10; i++) {
    const cell = cells.nth(i);
    const before = await cell.locator('.pair-test__sentence').evaluate((el) => el.firstChild?.textContent ?? '');
    await expect(cell.getByTestId('pair-test-typed')).toHaveText(kana.get(before)!);
  }
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '190-pair-test-checked');

  // The pair missed comes first in the next test.
  const opening = () => page.getByTestId('pair-test-row').first().locator('.pair-test__sentence').first().evaluate((el) => el.firstChild?.textContent);
  const missedPair = await opening();
  await page.getByRole('button', { name: 'Another test' }).click();
  await expect(page.getByTestId('pair-test-score')).toHaveCount(0);
  expect(await opening()).toBe(missedPair);
});

test('a set without test sentences says how to add them', async ({ page }) => {
  await page.goto('/#/pair-sets/1/test');
  await expect(page.getByTestId('pair-test-empty')).toContainText('No pair here has a test sentence on each side yet.');
});
