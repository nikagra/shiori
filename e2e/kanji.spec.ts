import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { expectNoHorizontalScroll, graduatePage, listId, resetDb, shot } from './helpers';

// Kanji pages. The end-to-end dictionary (test/fixtures/dict_sample.json)
// has a few kanji: 日 本 学 明 物 校 構 食 夜.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

/** Your words 夜 and 夜明け, checked as not known, so they wait for a page. */
async function nightWords(request: APIRequestContext) {
  const text = '夜/よる - evening, night\n夜明け/よあけ - dawn, daybreak';
  expect((await request.post('/api/import', { data: { text, list: 'manga' } })).ok()).toBeTruthy();
  const triage = (await (await request.get('/api/triage')).json()) as { words: { id: number }[] };
  for (const w of triage.words) await request.post(`/api/triage/${w.id}`, { data: { result: 'unknown' } });
}

test('a kanji page shows its readings and parts, your words with it, and words starting with it', async ({ page, request }, testInfo) => {
  await nightWords(request);
  const manga = await listId(request, 'Manga');
  await page.goto('/#/dict');
  const search = page.getByLabel('Search the dictionary');
  await search.fill('夜明け');
  await search.press('Enter');
  // The kanji in what you searched for show above the words.
  const strip = page.getByTestId('kanji-strip');
  await expect(strip.getByRole('link')).toHaveCount(2);
  await expect(strip.getByRole('link', { name: 'Kanji 夜: night, evening' })).toBeVisible();
  await expect(page.getByTestId('dict-row').first()).toContainText('夜明け');
  await strip.getByRole('link', { name: /^Kanji 夜/ }).click();

  await expect(page).toHaveURL(/#\/kanji\/%E5%A4%9C$/);
  await expect(page.getByRole('heading', { name: '夜', level: 1 })).toBeVisible();
  await expect(page.getByText('night, evening', { exact: true })).toBeVisible();
  await expect(page.getByTestId('kanji-kun')).toContainText('よよる');
  await expect(page.getByTestId('kanji-on')).toContainText('ヤ');
  await expect(page.getByText('8 strokes · radical 夕 (no. 36)')).toBeVisible();
  await expect(page.getByTestId('kanji-parts')).toHaveText('Parts: 亻夕亠');
  await expect(page.getByText('Jōyō kanji, taught in grade 2 · 487 of the 2,500 kanji most used in newspapers')).toBeVisible();
  await expect(page.locator('.kanji-head .badge')).toHaveText('N4');

  // Your words first, with their list and state; then the dictionary's.
  const mine = page.getByTestId('kanji-my-words').locator('.word-row');
  await expect(mine).toHaveCount(2);
  await expect(mine.first()).toContainText('Manga · waiting');
  const dictWords = page.getByRole('list', { name: 'Words starting with it' }).getByTestId('dict-row');
  await expect(dictWords.first()).toContainText('夜');
  await expect(page.getByRole('list', { name: 'Words starting with it' })).toContainText('夜明け');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '110-kanji-page');

  // A memory hook of your own for the kanji, kept.
  await page.getByLabel('Memory hook for 夜').fill('a person under the roof at night');
  await page.getByRole('button', { name: 'Save hook' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved.');
  await page.reload();
  await expect(page.getByLabel('Memory hook for 夜')).toHaveValue('a person under the roof at night');

  // Your word opens in its list, with its kanji under it.
  await mine.filter({ hasText: 'dawn' }).getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`#/lists/${manga}\\?word=`));
  const editor = page.getByRole('group', { name: 'Edit 夜明け' });
  await expect(editor.getByTestId('kanji-strip').getByRole('link')).toHaveText([/^夜/, /^明/]);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '111-word-kanji');
  await editor.getByTestId('kanji-strip').getByRole('link', { name: /^Kanji 明/ }).click();
  await expect(page.getByRole('heading', { name: '明', level: 1 })).toBeVisible();
});

test('a kanji page draws its strokes in order, from KanjiVG, when you open them', async ({ page }, testInfo) => {
  // The CDN, as the phone reaches it: every kanji gets the sample file (工, three strokes).
  const svg = readFileSync(join(import.meta.dirname, '..', 'test', 'fixtures', 'kanjivg_05de5.svg'), 'utf8');
  await page.route('https://cdn.jsdelivr.net/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: svg }));
  await page.goto('/#/kanji/夜');
  // Folded away until you open it.
  await expect(page.getByTestId('stroke-order')).toHaveCount(0);
  await page.getByText('Stroke order', { exact: true }).click();
  const strokes = page.getByRole('group', { name: 'Stroke order' }).getByTestId('stroke-order');
  await expect(strokes.getByRole('img', { name: '夜: 3 strokes, in order' })).toBeVisible();
  await expect(strokes.locator('.stroke-order__numbers text')).toHaveText(['1', '2', '3']);
  await strokes.getByRole('button', { name: 'Replay' }).click();
  await page.waitForTimeout(2000);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '115-kanji-strokes');

  // Without a connection it says so.
  await page.unroute('https://cdn.jsdelivr.net/**');
  await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
  await page.goto('/#/kanji/明');
  await page.getByText('Stroke order', { exact: true }).click();
  await expect(page.getByText('The stroke order needs a connection.')).toBeVisible();
});

test("a word's kanji open their pages from its dictionary entry", async ({ page }, testInfo) => {
  await page.goto('/#/dict/1358280');
  const head = page.locator('.dict-entry__word');
  await expect(head).toHaveAttribute('data-written', '食べる');
  // Each kanji in the word is a link, and the entry lists them with their meanings.
  await expect(page.getByRole('region', { name: 'Kanji in this word' })).toContainText('eat, food');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '112-entry-kanji');
  await head.getByRole('link', { name: '食' }).click();
  await expect(page.getByRole('heading', { name: '食', level: 1 })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Words starting with it' })).toContainText('食べ物');
  await expect(page.getByText('None of your words is written with it yet.')).toBeVisible();
  // A part that's a kanji opens its page; Back returns.
  await page.goto('/#/kanji/明');
  await page.getByTestId('kanji-parts').getByRole('link', { name: '日' }).click();
  await expect(page.getByRole('heading', { name: '日', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: '‹ Back' }).click();
  await expect(page.getByRole('heading', { name: '明', level: 1 })).toBeVisible();
  // Parts without a page of their own (亻 isn't in the sample dictionary) aren't links.
  await page.goto('/#/kanji/夜');
  await expect(page.getByTestId('kanji-parts').getByRole('link')).toHaveCount(0);
  // 々 only repeats a kanji: no page.
  expect((await page.request.get('/api/kanji/%E3%80%85')).status()).toBe(400);
  // A kanji the dictionary doesn't have still has a page, for your words.
  await page.goto('/#/kanji/良');
  await expect(page.getByText("This kanji isn't in the dictionary (or the kanji aren't loaded yet).")).toBeVisible();
});

test('#kanji searches only the kanji', async ({ page }, testInfo) => {
  await page.goto('/#/dict');
  const search = page.getByLabel('Search the dictionary');
  await search.fill('構わない #kanji');
  await search.press('Enter');
  await expect(page.getByTestId('kanji-strip').getByRole('link')).toHaveText([/^構posture, stance, appearance/]);
  await expect(page.getByTestId('dict-row')).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '113-dict-kanji-only');

  // Without kanji, #kanji finds kanji by reading, typed in romaji or kana.
  await search.fill('kou #kanji');
  await search.press('Enter');
  await expect(page.getByTestId('kanji-by-reading')).toHaveText('2 kanji read こう, most used first.');
  await expect(page.getByRole('region', { name: 'Kanji read こう' }).getByRole('link')).toHaveText([/^校/, /^構/]);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '114-dict-kanji-by-reading');
  await search.fill('かまえる #kanji');
  await search.press('Enter');
  await expect(page.getByRole('region', { name: 'Kanji read かまえる' }).getByRole('link')).toHaveText([/^構/]);
  await search.fill('nue #kanji');
  await search.press('Enter');
  await expect(page.getByText('No kanji is read ぬえ (or the kanji aren’t loaded yet).')).toBeVisible();
});

test('a review answer shows the kanji, without leaving the review', async ({ page, request }) => {
  await nightWords(request);
  await graduatePage(request, 2);
  await request.post('/api/test/make-due');
  await page.goto('/#/review');
  const card = page.getByTestId('review-card');
  if ((await card.getAttribute('data-direction')) === 'jp_en') {
    await page.getByRole('button', { name: 'Show answer' }).click();
  } else {
    const meaning = await card.locator('.prompt-meaning').innerText();
    await page.getByLabel('Answer in kana').fill(meaning.startsWith('dawn') ? 'よあけ' : 'よる');
    await page.getByRole('button', { name: 'Check' }).click();
  }
  const strip = card.getByTestId('kanji-strip');
  await expect(strip).toContainText('夜');
  await expect(strip).toContainText('night, evening');
  // A kanji opens in the dictionary sheet, and the review waits under it.
  await strip.getByRole('link', { name: /^Kanji 夜/ }).click();
  await expect(page.getByRole('dialog', { name: 'Dictionary' })).toBeVisible();
  await expect(page).toHaveURL(/#\/review$/);
  await page.getByRole('button', { name: 'Close the dictionary' }).click();
  await expect(strip).toContainText('night, evening');
});
