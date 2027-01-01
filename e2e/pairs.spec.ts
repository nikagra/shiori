import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, openStudy, resetDb, shot, tab } from './helpers';

// Pairs (#/pairs): Mikita's 53 jidoushi/tadoushi pairs come as the first set;
// sets and pairs are made in the app, a pair's words found in the
// dictionary or typed. The end-to-end dictionary is a small sample (戻る and
// 乗せる are in it, 戻す isn't).

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

test('the starting set as a notepad: each pair in its order, one side covered', async ({ page }, testInfo) => {
  await page.goto('/#/');
  await openStudy(page, 'Pairs');
  await expect(page).toHaveURL(/#\/pairs$/);
  await expect(page.getByTestId('pair-set')).toHaveText(/My pairs\s*53 pairs/);
  await shot(page, testInfo, '180-pair-sets');

  await page.getByTestId('pair-set').click();
  await expect(page.getByRole('heading', { name: 'My pairs' })).toBeVisible();
  await expect(tab(page, 'Study')).toHaveAttribute('aria-current', 'page');
  const rows = page.getByTestId('pair-row');
  await expect(rows).toHaveCount(53);
  await expect(rows.first()).toContainText('並ぶ・並べる');
  await expect(rows.first()).toContainText('ならぶ・ならべる');
  await expect(rows.first()).toContainText('to line upto line (things) up');
  await expect(page.getByText('Jidoushi first, then tadoushi.')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '181-pair-set');

  // Hide the pairs and recall each from its meanings; a tap turns one over.
  await page.getByRole('button', { name: 'Hide pairs' }).click();
  await expect(rows.first()).not.toContainText('並ぶ');
  await expect(rows.first()).toContainText('to line up');
  await rows.nth(11).getByRole('button').click();
  await expect(rows.nth(11)).toContainText('開く・開ける');
  await expect(rows.first()).not.toContainText('並ぶ');
  await shot(page, testInfo, '182-pair-set-hide-pairs');
  await page.getByRole('button', { name: 'Hide meanings' }).click();
  await expect(rows.first()).toContainText('並ぶ・並べる');
  await expect(rows.first()).not.toContainText('to line up');
  // Show all again: a tap opens the pair's editor.
  await page.getByRole('button', { name: 'Show all' }).click();
  await rows.nth(11).getByRole('link').click();
  await expect(page).toHaveURL(/#\/pairs\/12\?set=1$/);
  await expect(page.getByRole('heading', { name: '開く・開ける' })).toBeVisible();
  await expect(page.getByLabel('Kind of pair')).toHaveValue('transitivity');
  // Its words are from the dictionary; retyping one makes it a word typed by hand.
  const first = page.getByRole('group', { name: 'Jidoushi' });
  await expect(first.getByText('From the dictionary')).toBeVisible();
  await first.getByLabel('Kanji').fill('空く');
  await expect(first.getByText('Typed by hand')).toBeVisible();
  await expect(first.getByRole('button', { name: 'Find it in the dictionary' })).toBeVisible();
});

test('a new set with a pair found in the dictionary and typed by hand, and its test sentences', async ({ page }, testInfo) => {
  await page.goto('/#/pairs');
  await page.getByText('New set').click();
  await page.getByLabel('Set name').fill('L1・L2 自他動詞');
  await page.getByRole('button', { name: 'Add set' }).click();
  await expect(page.getByRole('heading', { name: 'L1・L2 自他動詞' })).toBeVisible();
  await expect(page.getByText('No pairs yet.')).toBeVisible();

  await page.getByRole('link', { name: 'Add a pair' }).click();
  await expect(page).toHaveURL(/#\/pair-sets\/\d+\/new$/);
  // The jidoushi from the dictionary…
  const first = page.getByRole('group', { name: 'Jidoushi' });
  await first.getByLabel('Find the jidoushi in the dictionary').fill('もどる');
  await first.getByRole('button', { name: 'Search' }).click();
  await first.getByTestId('dict-row').filter({ hasText: 'to turn back' }).getByRole('button').click();
  await expect(first.getByLabel('Kanji')).toHaveValue('戻る');
  await expect(first.getByLabel('Kana')).toHaveValue('もどる');
  await expect(first.getByText('From the dictionary')).toBeVisible();
  await expect(first.getByLabel('Meaning')).toHaveValue('to turn back (e.g. half-way)');
  // …the tadoushi typed by hand.
  const second = page.getByRole('group', { name: 'Tadoushi' });
  await second.getByRole('button', { name: 'Type it by hand' }).click();
  await second.getByLabel('Kanji').fill('戻す');
  await second.getByLabel('Kana').fill('もどす');
  await second.getByLabel('Meaning').fill('to put back');
  await first.getByLabel('Meaning').fill('to go back');
  await expect(page.getByRole('heading', { name: '戻る・戻す' })).toBeVisible();

  // A test sentence for each side, as the class test gives them.
  await page.getByRole('button', { name: 'Add a jidoushi sentence' }).click();
  await page.getByLabel('Jidoushi sentence 1', { exact: true }).fill('財布が＿＿。');
  await page.getByLabel('Jidoushi hint 1', { exact: true }).fill('came back');
  await page.getByLabel('Jidoushi answer 1', { exact: true }).fill('戻った');
  await page.getByRole('button', { name: 'Add a tadoushi sentence' }).click();
  await page.getByLabel('Tadoushi sentence 1', { exact: true }).fill('本を棚に＿＿ください。');
  await page.getByLabel('Tadoushi answer 1', { exact: true }).fill('戻して');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '183-pair-new');
  await page.getByRole('button', { name: 'Add pair' }).click();

  await expect(page.getByRole('heading', { name: 'L1・L2 自他動詞' })).toBeVisible();
  await expect(page.getByTestId('pair-row')).toHaveText(/戻る・戻す\s*もどる・もどす\s*to go back\s*to put back/);

  // The same pair again is refused.
  await page.getByRole('link', { name: 'Add a pair' }).click();
  for (const [group, kanji, kana] of [
    ['Jidoushi', '戻る', 'もどる'],
    ['Tadoushi', '戻す', 'もどす'],
  ]) {
    const g = page.getByRole('group', { name: group });
    await g.getByRole('button', { name: 'Type it by hand' }).click();
    await g.getByLabel('Kanji').fill(kanji);
    await g.getByLabel('Kana').fill(kana);
    await g.getByLabel('Meaning').fill('x');
  }
  await page.getByRole('button', { name: 'Add pair' }).click();
  await expect(page.getByText('you have 戻る・戻す already')).toBeVisible();

  // Opening the pair again shows its sentences; it can join another set.
  await page.getByRole('link', { name: 'L1・L2 自他動詞' }).click();
  await page.getByTestId('pair-row').getByRole('link').click();
  await expect(page.getByLabel('Jidoushi sentence 1', { exact: true })).toHaveValue('財布が＿＿。');
  await expect(page.getByLabel('Tadoushi answer 1', { exact: true })).toHaveValue('戻して');
  await page.getByRole('group', { name: 'Sets' }).getByLabel('My pairs').check();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'L1・L2 自他動詞' })).toBeVisible();
  // Opened again from this set, Back goes to this set, not to My pairs.
  await page.getByTestId('pair-row').getByRole('link').click();
  await expect(page.getByRole('link', { name: '‹ L1・L2 自他動詞' })).toBeVisible();
  await page.goto('/#/pairs');
  await expect(page.getByTestId('pair-set').first()).toHaveText(/My pairs\s*54 pairs/);
});

test('a word’s dictionary entry shows the pair it is in', async ({ page }, testInfo) => {
  await page.goto('/#/dict/1600270');
  await expect(page.getByTestId('word-pairs')).toHaveText('Pair: 乗る・乗せる');
  await shot(page, testInfo, '184-dict-entry-pair');
  await page.getByTestId('word-pairs').getByRole('link').click();
  await expect(page).toHaveURL(/#\/pairs\/5$/);
  await expect(page.getByRole('heading', { name: '乗る・乗せる' })).toBeVisible();
});
