import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, resetDb, shot, tab } from './helpers';

// Easy news (Mikita, 2 Jan 2027): a story from NHK now and then, never a
// daily task. Shiori links to the site and keeps no story; Today says so
// once after a week without one.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

test('Easy news: the site, a story read, its words to News, and the line on Today', async ({ page }, testInfo) => {
  // No story yet: Today's line shows, and "Not now" puts it away.
  await page.goto('/');
  const nudge = page.getByTestId('news-nudge');
  await expect(nudge).toContainText('A news story this week?');
  await expect(nudge.getByTestId('news-open')).toHaveAttribute('href', 'https://news.web.nhk/news/easy/');
  await expect(nudge.getByTestId('news-open')).toHaveAttribute('target', '_blank');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '230-news-today');
  await nudge.getByTestId('news-not-now').click();
  await expect(nudge).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.getByTestId('news-nudge')).toBeHidden();

  // The Reading tab: the site, and a story read.
  await tab(page, 'Reading').click();
  const card = page.getByTestId('news-card');
  await expect(card.getByTestId('news-last')).toHaveText('No story yet.');
  await expect(card.getByTestId('news-open')).toHaveAttribute('href', 'https://news.web.nhk/news/easy/');
  await card.getByTestId('news-read').click();
  await expect(card.getByTestId('news-last')).toHaveText('Last story: today.');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '231-news-reading');

  // The reminder can be turned off; it stays off.
  await card.getByTestId('news-reminder').uncheck();
  await page.reload();
  await expect(page.getByTestId('news-card').getByTestId('news-reminder')).not.toBeChecked();

  // A story's words go to News, made the first time.
  await page.getByTestId('news-add-words').click();
  await expect(page).toHaveURL(/#\/dict\/many\?list=\d+$/);
  await expect(page.getByRole('heading', { name: 'Add many words' })).toBeVisible();
  await expect(page.getByRole('link', { name: '‹ News' })).toHaveAttribute('href', /#\/lists\/\d+$/);
});
