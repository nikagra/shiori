import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, graduatePage, introduced, openStudy, resetDb, seedWords, shot, tab } from './helpers';

// Today (#/) and Study (Mikita, 17 Dec 2026 and 1 Jan 2027): one daily
// review across every kind of practice on Today, what to learn next of each,
// Words, Kanji and Pairs under Study, and the dictionary and settings at the top.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

test('Today: one daily review of words and kanji, and what to learn next of each', async ({ page, request }, testInfo) => {
  await seedWords(request, { unknown: 6 });
  await graduatePage(request, 4);
  await request.post('/api/test/make-due');
  await introduced(request);

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(tab(page, 'Today')).toHaveAttribute('aria-current', 'page');
  const review = page.getByTestId('daily-review');
  await expect(review.getByTestId('due-words')).toHaveText('4 words');
  await expect(review.getByTestId('due-kanji')).toHaveText('2 kanji');
  // Words first, then on to the kanji.
  await expect(page.getByTestId('start-review')).toHaveText('Start review: 6');
  await expect(page.getByTestId('start-review')).toHaveAttribute('href', '#/review?then=kanji');
  await expect(review.getByRole('link', { name: 'Only words' })).toHaveAttribute('href', '#/review');
  await expect(review.getByRole('link', { name: 'Only kanji' })).toHaveAttribute('href', '#/kanji-review');
  // Learn new: the words waiting, and Sakura N4's first batch (明 and 夜 are in later lessons).
  await expect(page.getByTestId('learn-words')).toContainText('New page from Manga · 2 waiting');
  await expect(page.getByTestId('learn-kanji')).toContainText('Sakura N4 · L1 batch 1');
  await expect(page.getByTestId('learn-kanji')).toHaveAttribute('href', /#\/kanji-lessons\/\d+\/batches\/1$/);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '160-today');

  // The tools at the top: the dictionary (a sheet over Today) and settings.
  const tools = page.getByRole('navigation', { name: 'Tools' });
  await tools.getByRole('link', { name: 'Dictionary' }).click();
  await expect(page.getByRole('dialog', { name: 'Dictionary' }).getByRole('heading', { name: 'Dictionary' })).toBeVisible();
  await page.getByRole('button', { name: 'Close the dictionary' }).click();

  // Study: a card for each kind you learn, with what's next of it and the way to its screens.
  await tab(page, 'Study').click();
  await expect(page).toHaveURL(/#\/study$/);
  await expect(tab(page, 'Study')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('study-card')).toHaveCount(4);
  // Words, Kanji, Pairs and the grammar map.
  await expect(page.getByRole('region', { name: 'Grammar' }).getByTestId('study-grammar')).toHaveAttribute('href', '#/grammar');
  const words = page.getByRole('region', { name: 'Words' });
  await expect(words.getByTestId('learn-words')).toContainText('New page from Manga · 2 waiting');
  await expect(words.getByRole('link', { name: /Lists/ })).toHaveAttribute('href', '#/lists');
  const kanji = page.getByRole('region', { name: 'Kanji' });
  await expect(kanji.getByTestId('study-course')).toContainText('Sakura N4 · L1 batch 1');
  await expect(kanji.getByRole('link', { name: /Kanji test practice/ })).toHaveAttribute('href', '#/kanji-test');
  const pairs = page.getByRole('region', { name: 'Pairs' });
  await expect(pairs.getByRole('link').first()).toHaveAttribute('href', '#/pairs');
  await expect(pairs.getByTestId('learn-pairs')).toContainText('My pairs · group 1');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '163-study');

  // Words: pages, practice and lists, under Study.
  await openStudy(page, 'Words');
  await expect(page).toHaveURL(/#\/words$/);
  await expect(page.getByRole('heading', { name: 'Words', exact: true })).toBeVisible();
  await expect(page.getByTestId('learned-pages')).toContainText('Learned pages (1)');
  await expect(page.getByRole('link', { name: 'Practise learned pages' })).toBeVisible();
  await expect(page.getByTestId('words-list').filter({ hasText: 'Manga' })).toContainText('2 waiting');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '161-words-tab');
  await page.getByRole('link', { name: /All lists/ }).click();
  await expect(page.getByRole('heading', { name: 'Lists', exact: true })).toBeVisible();
  await expect(tab(page, 'Study')).toHaveAttribute('aria-current', 'page');

  // Kanji: each course with its next batch, and test practice.
  await openStudy(page, 'Kanji');
  await expect(page.getByTestId('learn-batch')).toHaveText('Learn batch 1');
  await expect(page.getByTestId('kanji-course')).toContainText('2 of 200 kanji introduced');
  await expect(page.getByTestId('kanji-test-card')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '162-kanji-tab');
});

test('the words of the daily review go on to the kanji', async ({ page, request }) => {
  await introduced(request);
  // No words due: the review says so and offers the kanji.
  await page.goto('/#/review?then=kanji');
  await expect(page.getByTestId('review-done')).toHaveText('Nothing to review right now.');
  await page.getByTestId('review-then-kanji').click();
  await expect(page).toHaveURL(/#\/kanji-review$/);
  await expect(page.getByTestId('kanji-review-card')).toBeVisible();

  // On its own, a word review ends back on Today, with the kanji still due.
  await page.goto('/#/review');
  await expect(page.getByTestId('review-done')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to Today' })).toBeVisible();
  await expect(page.getByTestId('review-then-kanji')).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.getByTestId('due-kanji')).toHaveText('2 kanji');
});

test('Today with a page under way, and with nothing to review or learn', async ({ page, request }) => {
  await seedWords(request, { unknown: 3 });
  expect((await request.post('/api/pages', { data: { size: 3 } })).ok()).toBeTruthy();
  await page.goto('/');
  // The page under way comes first; with no kanji introduced, review is words only.
  await expect(page.getByTestId('learn-words')).toContainText('Page 1 · Manga · Step 1 of 2');
  await expect(page.getByTestId('due-kanji')).toHaveCount(0);
  await expect(page.getByTestId('review-none')).toBeVisible();

  await resetDb(request);
  await page.reload();
  await expect(page.getByTestId('learn-words')).toContainText('No words waiting');
  await expect(page.getByTestId('learn-words')).toHaveAttribute('href', '#/dict');

  // #/kanji alone is the dictionary's kanji search, so the search icon is marked, not the Study tab.
  await page.goto('/#/kanji');
  await expect(page.getByRole('navigation', { name: 'Tools' }).getByRole('link', { name: 'Dictionary' })).toHaveAttribute('aria-current', 'page');
  await expect(tab(page, 'Study')).not.toHaveAttribute('aria-current', 'page');
  // Every screen under Study keeps it marked.
  for (const at of ['/#/words', '/#/practise', '/#/kanji-test', '/#/pair-sets/1']) {
    await page.goto(at);
    await expect(tab(page, 'Study')).toHaveAttribute('aria-current', 'page');
  }
});
