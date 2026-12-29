import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, resetDb, shot, tab } from './helpers';

// Reading manga and books (Mikita, 29 Dec 2026): Shiori beside your own paper
// copy, a chapter page by page and bubble by bubble. The chapter here is made
// up: the repository holds no book text (it's public).

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

const CHAPTER = {
  kind: 'manga',
  work: 'Test manga',
  volume: 1,
  chapter: 2,
  title: 'The mountain',
  pages: [
    {
      label: 52,
      bubbles: [
        {
          text: '鬼[おに]は今日[きょう]もご飯[はん]を食[た]べることにした',
          translation: 'The ogre decided to eat rice today as well.',
          words: [
            { word: '鬼', reading: 'おに', meaning: 'ogre, demon' },
            { word: '食べる', reading: 'たべる', meaning: 'to eat' },
          ],
          grammar: [
            { pattern: '～ことにした', level: 'N4', note: 'decided to …: his own decision' },
            { pattern: 'AというよりB', level: 'N3', note: 'rather than A, B' },
          ],
        },
        { text: 'さらに', translation: 'On top of that,', words: [], grammar: [] },
      ],
    },
    { label: 53, bubbles: [{ text: '山[やま]を下[くだ]る', translation: 'Going down the mountain.', words: [], grammar: [] }] },
  ],
};

test('Reading: add a chapter, read it page by page, open a translation and add a word', async ({ page }, testInfo) => {
  await page.goto('/#/reading');
  await expect(tab(page, 'Reading')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('reading-empty')).toBeVisible();

  // A broken file says what's wrong; a good one adds the chapter.
  const file = page.getByTestId('reading-file');
  await file.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...CHAPTER, kind: 'comic' })) });
  await expect(page.getByTestId('reading-problems')).toContainText('kind must be manga or book');
  await file.setInputFiles({ name: 'ch2.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(CHAPTER)) });
  await expect(page.getByTestId('reading-added')).toHaveText('1 chapter added.');
  await expect(page.getByTestId('reading-chapter')).toContainText('Volume 1 · Chapter 2: The mountain');
  await expect(page.getByTestId('reading-chapter')).toContainText('2 pages');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '210-reading-tab');

  // The first page: furigana only over kanji you don't know yet (鬼 is past N4), the words, grammar now and for later.
  await page.getByTestId('reading-continue').click();
  await expect(page).toHaveURL(/#\/reading\/\d+\?page=1$/);
  const chapterUrl = page.url().replace(/\?page=1$/, '');
  await expect(page.getByTestId('reading-page')).toHaveText('Page 52 · 1 of 2');
  const bubble = page.getByTestId('reading-bubble').first();
  await expect(bubble.locator('rt')).toHaveText(['おに']);
  await expect(bubble.getByTestId('reading-word')).toHaveText(['鬼おに ogre, demon', '食べるたべる to eat']);
  await expect(bubble.getByTestId('reading-grammar').first()).toHaveText('～ことにした N4decided to …: his own decision');
  await expect(bubble.getByTestId('reading-later').getByTestId('reading-grammar')).toHaveText(['AというよりB N3rather than A, B']);
  await expect(bubble.getByTestId('reading-later')).toContainText('For later: N3 grammar');
  await expect(bubble.getByText('rather than A, B')).toBeHidden();
  await expect(bubble.getByTestId('reading-translation')).toHaveCount(0);
  await bubble.getByTestId('reading-show-translation').click();
  await expect(bubble.getByTestId('reading-translation')).toHaveText('The ogre decided to eat rice today as well.');
  await bubble.getByTestId('reading-later').locator('summary').click();
  await expect(bubble.getByText('rather than A, B')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '211-reading-page');

  // A word opens in the dictionary sheet, with Manga as its list.
  await bubble.getByRole('link', { name: /食べる/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Dictionary' });
  await sheet.getByTestId('dict-row').first().getByRole('link').first().click();
  await sheet.getByRole('button', { name: 'Add to list' }).click();
  await expect(sheet.getByLabel('To list').locator('option:checked')).toHaveText('Manga');
  await sheet.getByRole('button', { name: 'Add to Manga' }).click();
  await expect(sheet.getByText('Added 食べる to Manga.', { exact: false })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(bubble.getByTestId('reading-word').nth(1)).toHaveClass('is-mine');
  await expect(bubble.getByTestId('reading-word').nth(1)).toContainText('in Manga');

  // The next page; the translation opened before is closed on it. The last page ends the chapter.
  await page.getByTestId('reading-next').click();
  await expect(page.getByTestId('reading-page')).toHaveText('Page 53 · 2 of 2');
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(page.getByTestId('reading-translation')).toHaveCount(0);
  await expect(page.getByTestId('reading-next')).toHaveCount(0);
  await page.getByTestId('reading-previous').click();
  await expect(page.getByTestId('reading-page')).toHaveText('Page 52 · 1 of 2');
  await expect(page.getByTestId('reading-translation')).toHaveCount(0);

  // Shiori keeps the page you're on: the tab offers to go on from it.
  const saved = page.waitForResponse((r) => r.url().includes('/page') && r.request().method() === 'PUT');
  await page.getByTestId('reading-next').click();
  await saved;
  await tab(page, 'Reading').click();
  await expect(page.getByTestId('reading-chapter')).toContainText('Page 2 of 2');
  await expect(page.getByTestId('reading-continue')).toHaveText('Go on from page 2');
  await page.goto(chapterUrl);
  await expect(page.getByTestId('reading-page')).toHaveText('Page 53 · 2 of 2');
  await page.getByTestId('reading-finish').click();
  await expect(page.getByTestId('reading-chapter')).toContainText('Read');
  await expect(page.getByTestId('reading-continue')).toHaveCount(0);
});

test('Reading: the tab goes on from the page you were on', async ({ page, request }) => {
  expect((await request.post('/api/reading/chapters', { data: { chapters: [CHAPTER] } })).ok()).toBeTruthy();
  const [chapter] = (await (await request.get('/api/reading/chapters')).json()) as { id: number }[];
  expect((await request.put(`/api/reading/chapters/${chapter.id}/page`, { data: { page: 1, done: true } })).ok()).toBeTruthy();
  await page.goto('/#/reading');
  await expect(page.getByTestId('reading-chapter')).toContainText('Read');
  await expect(page.getByTestId('reading-continue')).toHaveCount(0);
  expect((await request.post('/api/reading/chapters', { data: { chapters: [{ ...CHAPTER, chapter: 3, pages: [...CHAPTER.pages, CHAPTER.pages[1]] }] } })).ok()).toBeTruthy();
  const all = (await (await request.get('/api/reading/chapters')).json()) as { id: number; chapter: number }[];
  const third = all.find((c) => c.chapter === 3)!;
  expect((await request.put(`/api/reading/chapters/${third.id}/page`, { data: { page: 1 } })).ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByTestId('reading-continue')).toHaveText('Go on from page 2');
  await page.getByTestId('reading-continue').click();
  await expect(page.getByTestId('reading-page')).toHaveText('Page 53 · 2 of 3');
});
