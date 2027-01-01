import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, FIXTURE, openStudy, resetDb, shot, tab } from './helpers';

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

test('import a Renshuu export, then sort words by recalling them', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByText('Welcome. Start by')).toBeVisible();
  await shot(page, testInfo, '01-home-empty');

  await page.getByRole('link', { name: 'importing a Renshuu list' }).click();
  await page.getByLabel('Export file').setInputFiles(FIXTURE);
  await page.getByRole('button', { name: /Import renshuu_custom_sample/ }).click();
  await expect(page.getByTestId('import-result')).toContainText('Added 48 words');
  await expect(page.getByTestId('import-result')).toContainText('custom format');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '02-import-done');
  await expect(page.getByRole('link', { name: 'check which ones you already know' })).toBeVisible();

  // Importing the same file again adds nothing.
  await page.getByRole('button', { name: /Import renshuu_custom_sample/ }).click();
  await expect(page.getByTestId('import-result')).toContainText('Added 0 words, skipped 48');

  // Checking is what Today offers to learn next while no words wait for a page.
  await tab(page, 'Today').click();
  await expect(page.getByTestId('learn-words')).toContainText('48 imported, to check');
  await page.getByTestId('learn-words').click();
  await expect(page.getByTestId('triage-remaining')).toHaveText('48 left');
  // Meaning stays hidden until you commit.
  await expect(page.getByRole('button', { name: 'I knew it' })).toHaveCount(0);
  await shot(page, testInfo, '03-check-prompt');

  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(page.getByTestId('triage-card').locator('.meaning__core')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '04-check-answer');
  await page.getByRole('button', { name: 'I knew it' }).click();
  await expect(page.getByTestId('triage-remaining')).toHaveText('47 left');

  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Show answer' }).click();
    await page.getByRole('button', { name: 'I didn’t know' }).click();
  }
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: /Not worth learning/ }).click();
  await expect(page.getByTestId('triage-remaining')).toHaveText('43 left');

  await tab(page, 'Today').click();
  await expect(page.getByTestId('learn-words')).toContainText('3 waiting');
  // The known word's meaning→Japanese card is new and due today.
  await expect(page.getByTestId('due-words')).toHaveText('1 word');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '05-home-after-check');
  await openStudy(page, 'Words');
  await expect(page.getByTestId('words-to-check')).toContainText('43 imported, to check');
});

test('reports lines it cannot read', async ({ page }) => {
  await page.goto('/#/import');
  await page.getByLabel('…or paste it').fill('犬/いぬ - dog\nthis line is broken\n猫/ねこ - cat');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByTestId('import-result')).toContainText('Added 2 words');
  await expect(page.getByText('1 lines could not be read')).toBeVisible();
});
