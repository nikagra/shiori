import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalScroll, resetDb, shot, tab } from './helpers';

// Easy news (Mikita, 2 Jan 2027): a story from NHK now and then, never a
// daily task. Shiori links to the site and keeps no story; Today shows a
// line when a week has passed without a story or a "Not now" (and from the
// start), until you answer it.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

/** Waits for the news state to be saved (POST) or loaded (GET). */
const newsAnswer = (page: Page, method: 'GET' | 'POST') =>
  page.waitForResponse((r) => r.url().endsWith('/api/news') && r.request().method() === method && r.ok());

test('Easy news: the site, a story read, its words to News, and the line on Today', async ({ page }, testInfo) => {
  // No story yet: Today's line shows, and "Not now" puts it away.
  await page.goto('/');
  const nudge = page.getByTestId('news-nudge');
  await expect(nudge).toContainText('A news story this week?');
  await expect(nudge.getByTestId('news-open')).toHaveAttribute('href', 'https://news.web.nhk/news/easy/');
  await expect(nudge.getByTestId('news-open')).toHaveAttribute('target', '_blank');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '230-news-today');
  await Promise.all([newsAnswer(page, 'POST'), nudge.getByTestId('news-not-now').click()]);
  await expect(nudge).toBeHidden();
  // Loaded again, it stays away (the answer has come, so the line would show by now).
  const loaded = newsAnswer(page, 'GET');
  await page.reload();
  await loaded;
  await expect(page.getByTestId('daily-review')).toBeVisible();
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
  await Promise.all([newsAnswer(page, 'POST'), card.getByTestId('news-reminder').uncheck()]);
  await page.reload();
  await expect(page.getByTestId('news-card').getByTestId('news-reminder')).not.toBeChecked();

  // A story's words go to News, made the first time.
  await page.getByTestId('news-add-words').click();
  await expect(page).toHaveURL(/#\/dict\/many\?list=\d+$/);
  await expect(page.getByRole('heading', { name: 'Add many words' })).toBeVisible();
  await expect(page.getByRole('link', { name: '‹ News' })).toHaveAttribute('href', /#\/lists\/\d+$/);
});

test("Easy news: 'I read one' on Today's line, and an answer that isn't saved says so", async ({ page }) => {
  await page.goto('/');
  const nudge = page.getByTestId('news-nudge');
  await expect(nudge).toBeVisible();

  // Not saved: the line stays and says why.
  await page.route('**/api/news', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 500, json: { error: 'internal error' } }) : route.fallback()));
  await nudge.getByTestId('news-nudge-read').click();
  await expect(nudge.getByTestId('news-nudge-error')).toContainText('Not saved');
  await expect(nudge).toBeVisible();

  // Saved: the line goes, and Reading has the story.
  await page.unroute('**/api/news');
  await Promise.all([newsAnswer(page, 'POST'), nudge.getByTestId('news-nudge-read').click()]);
  await expect(nudge).toBeHidden();
  await tab(page, 'Reading').click();
  await expect(page.getByTestId('news-last')).toHaveText('Last story: today.');
});
