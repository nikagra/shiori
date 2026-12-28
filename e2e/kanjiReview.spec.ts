import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, introduced, resetDb, shot, studyDay } from './helpers';

// Kanji review (#/kanji-review): introduced kanji come back along their
// sides (writing, meaning, and each on and kun reading), each graded on its
// own, the readings asked being the ones your lesson words use, each asked
// inside one of those words. The end-to-end dictionary has
// only a few kanji (日 本 学 明 物 校 構 食 夜).

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

test('a kanji’s due sides asked together, each graded on its own, a miss practised again; writing another day', async ({ page, request }, testInfo) => {
  await introduced(request);
  await page.goto('/#/');
  // Today's daily review counts the kanji; with no words due, it starts with them.
  await expect(page.getByTestId('due-kanji')).toHaveText('2 kanji');
  await expect(page.getByTestId('start-review')).toHaveText('Start review: 2');
  await page.getByTestId('start-review').click();
  await expect(page).toHaveURL(/#\/kanji-review$/);

  // 明 first (L2): its first day asks meaning and kun with the kanji shown; writing waits for a day of its own.
  const card = page.getByTestId('kanji-review-card');
  await expect(card).toHaveAttribute('data-vector', 'meaning');
  await expect(card.getByLabel('Sides today')).toHaveText(/^Meaning\s*Kun reading$/);
  await expect(page.getByTestId('review-kanji')).toHaveText('明');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(page.getByTestId('kanji-review-answer')).toContainText('bright');
  // Its words, but not their kana: あか is asked next.
  await expect(page.getByTestId('kanji-review-words')).toContainText('明るい');
  await expect(page.getByTestId('kanji-review-words')).not.toContainText('あかるい');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '141-kanji-review-meaning-answer');
  await page.getByRole('button', { name: 'Good' }).click();

  // Kun あか, asked inside the word that reads it so: 明るい, 明 marked. A wrong answer counts as Again.
  await expect(card).toHaveAttribute('data-vector', 'kun');
  await expect(page.getByTestId('reading-word')).toHaveText('明るい');
  await expect(page.getByTestId('reading-word').locator('mark')).toHaveText('明');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '142-kanji-review-kun-in-word');
  await page.getByLabel('Reading of 明るい').fill('akai');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('typed-result')).toHaveText('Not quite: you typed “あかい”');
  await expect(page.getByTestId('reading-word-answer')).toContainText('あかるい');
  await expect(page.getByTestId('reading-word-answer')).toContainText('bright');
  // Its kanji open in the dictionary sheet, the card waiting underneath (Mikita, 26 Dec).
  await page.getByTestId('reading-word-answer').getByRole('link', { name: /^Kanji 明/ }).click();
  await expect(page.getByRole('dialog', { name: 'Dictionary' })).toContainText('bright');
  await expect(page).toHaveURL(/#\/kanji-review$/);
  await page.getByRole('button', { name: 'Close the dictionary' }).click();
  await expect(page.getByTestId('typed-result')).toHaveText('Not quite: you typed “あかい”');
  await expect(page.getByTestId('asked-readings')).toContainText('あか.るい');
  await expect(page.getByTestId('again-note')).toBeVisible();
  // Kanji have no leeches: the menu beside Continue offers the typo, not Almost.
  await page.getByRole('button', { name: 'Other ways to count it' }).click();
  await expect(page.getByTestId('typo')).toBeVisible();
  await expect(page.getByTestId('almost')).toHaveCount(0);
  await page.getByRole('button', { name: 'Other ways to count it' }).click();
  // The word just read isn't listed again under it (明 has no other word here).
  await expect(page.getByTestId('kanji-review-words')).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '142b-kanji-review-kun-miss');
  await page.getByRole('button', { name: 'Continue' }).click();

  // Missed: type the word once while it shows, as in word review (Mikita, 24 Dec), then it comes back.
  await expect(page.getByTestId('encode-prompt')).toContainText('Type あかるい once');
  await expect(page.getByTestId('encode-prompt')).toContainText('It comes back after 1 other kanji.');
  await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
  await page.getByLabel('Type the word').fill('akai');
  await page.getByLabel('Type the word').press('Enter');
  await expect(page.getByTestId('copy-result')).toContainText('you typed “あかい”');
  await expect(card).toHaveAttribute('data-vector', 'kun');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '142c-kanji-review-type-it-once');
  await page.getByLabel('Type the word').fill('akarui');
  await page.getByLabel('Type the word').press('Enter');

  // 夜 (L10): meaning, then kun よる; no on side (no word reads it ヤ).
  await expect(card).toHaveAttribute('data-vector', 'meaning');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: 'Easy' }).click();
  await expect(card).toHaveAttribute('data-vector', 'kun');
  await expect(page.getByTestId('reading-word')).toHaveText('夜');
  await page.getByLabel('Reading of 夜').fill('yoru');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('typed-result')).toHaveText('Correct');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '143-kanji-review-kun-right');
  await page.getByRole('button', { name: 'Good' }).click();

  // 明's kun again, as practice.
  await expect(page.getByTestId('retry-badge')).toBeVisible();
  await expect(card).toHaveAttribute('data-vector', 'kun');
  await page.getByLabel('Reading of 明るい').fill('akarui');
  await page.getByRole('button', { name: 'Check' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByTestId('kanji-review-done')).toHaveText('Done: 2 kanji reviewed.');
  await shot(page, testInfo, '144-kanji-review-done');

  // Graded once each: nothing more today; writing, still new, comes another day.
  await page.goto('/#/');
  await expect(page.getByTestId('due-kanji')).toHaveText('0 kanji');
  await expect(page.getByTestId('review-none')).toBeVisible();
  for (const k of ['明', '夜']) {
    await page.goto(`/#/kanji/${encodeURIComponent(k)}`);
    await expect(page.getByTestId('kanji-in-review')).toContainText('Writing: new');
    await expect(page.getByTestId('kanji-in-review')).toContainText('Meaning: next');
  }
});

test('writing alone is asked from a word in kana, as the test asks', async ({ page, request }, testInfo) => {
  await introduced(request);
  // KanjiVG strokes for the faint copy to trace over (a fixture: 序's strokes stand in for any kanji).
  const svg = readFileSync(join(import.meta.dirname, '..', 'test', 'fixtures', 'kanjivg_05de5.svg'), 'utf8');
  await page.route('https://cdn.jsdelivr.net/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: svg }));
  // The cards are made as the queue loads; then only the writing sides are due.
  const day = studyDay();
  expect((await request.get('/api/kanji-review', { params: { dayStart: day.start.toISOString(), dayEnd: day.end.toISOString() } })).ok()).toBeTruthy();
  expect((await request.post('/api/test/kanji-due', { data: { vectors: ['writing'] } })).ok()).toBeTruthy();
  await page.goto('/#/kanji-review');
  const card = page.getByTestId('kanji-review-card');
  await expect(card).toHaveAttribute('data-vector', 'writing');
  await expect(card.getByLabel('Sides today')).toHaveText('Writing');
  await expect(page.getByTestId('writing-prompt')).toHaveAttribute('aria-label', '[あか]るい');
  await expect(page.getByTestId('review-kanji')).toHaveCount(0);
  await expect(page.getByRole('img', { name: /Square 1 of 1/ })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '140-kanji-review-writing');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(page.getByTestId('review-kanji')).toHaveText('明');
  await page.getByRole('button', { name: 'Good' }).click();
  // 夜 from 夜 (よる): missed, so traced once over a faint copy before it comes back.
  await expect(page.getByTestId('writing-prompt')).toHaveAttribute('aria-label', '[よる]');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: 'Again' }).click();
  await expect(page.getByTestId('encode-prompt')).toContainText('Trace 夜 once over the faint copy');
  await expect(page.getByRole('button', { name: 'Again' })).toHaveCount(0);
  // Done once something is traced.
  await expect(page.getByRole('button', { name: 'Done' })).toBeDisabled();
  const square = page.getByRole('img', { name: /tracing 夜/ });
  await square.scrollIntoViewIfNeeded();
  const box = (await square.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
  await page.mouse.down();
  for (let i = 1; i <= 5; i++) await page.mouse.move(box.x + box.width * (0.2 + 0.12 * i), box.y + box.height * 0.3);
  await page.mouse.up();
  await expect(square).toHaveAccessibleName(/1 strokes/);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '140b-kanji-review-trace-once');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByTestId('retry-badge')).toBeVisible();
  await expect(page.getByTestId('writing-prompt')).toHaveAttribute('aria-label', '[よる]');
});

test('a kanji’s page: the readings asked, switched on or off by hand', async ({ page, request }, testInfo) => {
  await introduced(request);
  // Its cards are made with the first review that needs them.
  const { start, end } = studyDay();
  const count = await request.get(`/api/kanji-review/count?dayStart=${start.toISOString()}&dayEnd=${end.toISOString()}`);
  expect(await count.json()).toEqual({ due: 2, introduced: 2 });
  await page.goto(`/#/kanji/${encodeURIComponent('夜')}`);
  const review = page.getByTestId('kanji-in-review');
  await expect(review).toContainText('Writing: new · Meaning: new · Kun reading よる: new');
  await expect(review.getByRole('checkbox', { name: /よる/ })).toBeChecked();
  await expect(review.getByRole('checkbox', { name: /よる/ })).toHaveAccessibleName(/your words/);
  await expect(review.getByRole('checkbox', { name: /ヤ/ })).not.toBeChecked();
  // Ticked once the server has it.
  await review.getByRole('checkbox', { name: /ヤ/ }).click();
  await expect(review.getByRole('checkbox', { name: /ヤ/ })).toBeChecked();
  await expect(review.getByRole('checkbox', { name: /ヤ/ })).toHaveAccessibleName(/on by hand/);
  await expect(review).toContainText('On reading ヤ: new');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '145-kanji-readings-asked');
  // Unticking it goes back to following the words.
  await review.getByRole('checkbox', { name: /ヤ/ }).click();
  await expect(review.getByRole('checkbox', { name: /ヤ/ })).not.toBeChecked();
  await expect(review.getByRole('checkbox', { name: /ヤ/ })).not.toHaveAccessibleName(/by hand/);

  // In review, 夜 now asks no on reading.
  await page.goto('/#/kanji-review');
  await expect(page.getByTestId('kanji-review-card').getByLabel('Sides today')).toHaveText(/^Meaning\s*Kun reading$/);
});

test('a reading asked alone: its meaning as a hint caps the grade, and a miss is typed into its boxes once', async ({ page, request }, testInfo) => {
  await introduced(request);
  // 夜's on reading ヤ, which none of your words uses, switched on by hand: asked on its own.
  const day = studyDay();
  expect((await request.get('/api/kanji-review', { params: { dayStart: day.start.toISOString(), dayEnd: day.end.toISOString() } })).ok()).toBeTruthy();
  expect((await request.put(`/api/kanji/${encodeURIComponent('夜')}/readings`, { data: { reading: 'ヤ', asked: true } })).ok()).toBeTruthy();
  expect((await request.post('/api/test/kanji-due', { data: { vectors: ['on'] } })).ok()).toBeTruthy();
  await page.goto('/#/kanji-review');
  const card = page.getByTestId('kanji-review-card');
  await expect(card).toHaveAttribute('data-vector', 'on');
  await expect(page.getByTestId('review-kanji')).toHaveText('夜');

  // The hint: the kanji's meaning, and the grade capped at Hard.
  await page.getByRole('button', { name: 'What does it mean? (caps the grade at Hard)' }).click();
  await expect(page.getByTestId('reading-hint')).toContainText('night');
  await page.getByLabel(/On reading 1 of 1/).fill('yo');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('typed-result')).toContainText('Not quite');
  await page.getByRole('button', { name: 'Continue' }).click();

  // Missed: typed once into its box, as the box takes it.
  await expect(page.getByTestId('encode-prompt')).toContainText('Type ヤ once');
  await page.getByLabel(/On reading 1 of 1/).fill('yo');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('copy-result')).toContainText('you typed “よ”');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '146-kanji-review-type-reading-once');
  await page.getByLabel(/On reading 1 of 1/).fill('ya');
  await page.getByRole('button', { name: 'Check' }).click();

  // Back as practice: right now, and the hint caps nothing there.
  await expect(page.getByTestId('retry-badge')).toBeVisible();
  await expect(page.getByRole('button', { name: 'What does it mean?', exact: true })).toBeVisible();
  await page.getByLabel(/On reading 1 of 1/).fill('ya');
  await page.getByRole('button', { name: 'Check' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByTestId('kanji-review-done')).toBeVisible();
});

test('a reading in a word: the word’s meaning as a hint caps the grade at Hard', async ({ page, request }) => {
  await introduced(request);
  const day = studyDay();
  expect((await request.get('/api/kanji-review', { params: { dayStart: day.start.toISOString(), dayEnd: day.end.toISOString() } })).ok()).toBeTruthy();
  expect((await request.post('/api/test/kanji-due', { data: { vectors: ['kun'] } })).ok()).toBeTruthy();
  await page.goto('/#/kanji-review');
  await expect(page.getByTestId('reading-word')).toHaveText('明るい');
  await expect(page.getByTestId('reading-hint')).toHaveCount(0);
  await page.getByRole('button', { name: 'What does the word mean? (caps the grade at Hard)' }).click();
  await expect(page.getByTestId('reading-hint')).toHaveText('bright');
  await page.getByLabel('Reading of 明るい').fill('akarui');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByRole('button', { name: 'Hard' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Good' })).toBeDisabled();
});
