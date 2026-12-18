import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, graduatePage, resetDb, seedWords, shot } from './helpers';

// The dictionary from anywhere (Mikita, 3 and 17 Dec 2026): it opens in a
// sheet over the screen you're on, so a review waits underneath.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
  await seedWords(request, { unknown: 4 });
  await graduatePage(request, 4);
  await request.post('/api/test/make-due');
});

test('the dictionary opens over a review, and the review waits on the same card', async ({ page }, testInfo) => {
  await page.goto('/#/review');
  const card = page.getByTestId('review-card');
  await expect(card).toBeVisible();
  const before = (await card.textContent())!;

  await page.getByRole('navigation', { name: 'Tools' }).getByRole('link', { name: 'Dictionary' }).click();
  const sheet = page.getByRole('dialog', { name: 'Dictionary' });
  await expect(sheet).toBeVisible();
  // The review is still the page underneath.
  await expect(page).toHaveURL(/#\/review$/);
  const search = sheet.getByLabel('Search the dictionary');
  await expect(search).toBeFocused();
  await search.fill('taberu');
  await search.press('Enter');
  await expect(sheet.getByTestId('dict-row').first()).toContainText('食べる');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '170-dict-sheet-search');

  // An entry opens in the sheet, and its back link returns to the results there.
  await sheet.getByTestId('dict-row').first().getByRole('link').first().click();
  await expect(sheet.getByRole('region', { name: 'Entry' })).toBeVisible();
  await expect(page).toHaveURL(/#\/review$/);
  await shot(page, testInfo, '171-dict-sheet-entry');
  // Keys typed with the sheet open aren't the review's (1 would be a grade).
  await page.keyboard.press('Space');
  await page.keyboard.press('1');
  await sheet.getByRole('link', { name: /^‹ Results for/ }).click();
  await expect(sheet.getByTestId('dict-row').first()).toContainText('食べる');

  // Closed: the same card, as it was.
  await sheet.getByRole('button', { name: 'Close the dictionary' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(card).toHaveText(before);

  // Escape closes it too (outside a box you type in).
  await page.getByRole('navigation', { name: 'Tools' }).getByRole('link', { name: 'Dictionary' }).click();
  await expect(page.getByRole('dialog', { name: 'Dictionary' })).toBeVisible();
  await page.getByRole('dialog', { name: 'Dictionary' }).focus();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Dictionary' })).toHaveCount(0);
  await expect(card).toHaveText(before);
});

test('on its own page the dictionary stays a page', async ({ page }) => {
  await page.goto('/#/dict');
  await page.getByLabel('Search the dictionary').fill('taberu');
  await page.getByLabel('Search the dictionary').press('Enter');
  await page.getByTestId('dict-row').first().getByRole('link').first().click();
  await expect(page).toHaveURL(/#\/dict\/\d+/);
  await expect(page.getByRole('dialog', { name: 'Dictionary' })).toHaveCount(0);
});

test('a kanji tapped on a review card opens in the sheet', async ({ page }) => {
  await page.goto('/#/review');
  await page.getByRole('button', { name: 'Show answer' }).click();
  const kanji = page.getByTestId('review-card').getByRole('link', { name: /^Kanji / }).first();
  await kanji.click();
  const sheet = page.getByRole('dialog', { name: 'Dictionary' });
  await expect(sheet.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/#\/review$/);
  // Its Back closes the sheet when it is the first place in it.
  await sheet.getByRole('button', { name: '‹ Back' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByTestId('review-card')).toBeVisible();
});

test('a tap outside closes the sheet; Escape in a box you type in does not', async ({ page }) => {
  await page.goto('/#/review');
  await page.getByRole('navigation', { name: 'Tools' }).getByRole('link', { name: 'Dictionary' }).click();
  const sheet = page.getByRole('dialog', { name: 'Dictionary' });
  const search = sheet.getByLabel('Search the dictionary');
  await search.fill('taberu');
  await search.press('Escape');
  await expect(sheet).toBeVisible();
  // The review underneath can't be reached by Tab while the sheet is open.
  for (let i = 0; i < 8; i++) await page.keyboard.press('Tab');
  await expect(page.getByTestId('review-card')).not.toContainText('Again');
  expect(await page.evaluate(() => document.activeElement?.closest('[data-dict-sheet]') !== null || document.activeElement === document.body)).toBe(true);
  await page.mouse.click(5, 5);
  await expect(sheet).toHaveCount(0);
});
