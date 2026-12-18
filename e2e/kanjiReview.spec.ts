import { expect, test, type APIRequestContext } from '@playwright/test';
import { expectNoHorizontalScroll, listId, resetDb, shot, studyDay } from './helpers';

// Kanji review (#/kanji-review): introduced kanji come back along their
// sides (writing, meaning, on, kun), each graded on its own, the readings
// asked being the ones your lesson words use. The end-to-end dictionary has
// only a few kanji (日 本 学 明 物 校 構 食 夜).

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

/** Sakura N4's word list with 明るい and 夜, both looked up (for their furigana) and linked to their lessons, and 明 (L2) and 夜 (L10) introduced yesterday. */
async function introduced(request: APIRequestContext) {
  expect((await request.post('/api/lists', { data: { name: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  const text = '明るい/あかるい - bright\n夜/よる - night';
  expect((await request.post('/api/import', { data: { text, list: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  for (let i = 0; i < 5; i++) {
    const r = await (await request.post('/api/dict/look-up')).json();
    if (r.remaining === 0) break;
  }
  const [sakura] = (await (await request.get('/api/kanji-courses')).json()) as { id: number; lessons: { id: number; label: string }[] }[];
  const list = await listId(request, 'Sakura Kanji Vocab');
  expect((await request.put(`/api/kanji-courses/${sakura.id}`, { data: { listId: list } })).ok()).toBeTruthy();
  // Readings come only from words linked to a lesson: 明るい to L2, 夜 to L10.
  const words = (await (await request.get(`/api/lists/${list}/words`)).json()) as { id: number; kanji: string }[];
  const lesson = (n: number) => sakura.lessons.find((l) => l.label === String(n))!.id;
  const word = (kanji: string) => words.find((w) => w.kanji === kanji)!.id;
  const links = [{ lessonId: lesson(2), wordId: word('明るい') }, { lessonId: lesson(10), wordId: word('夜') }];
  expect((await request.post('/api/kanji-lessons/links', { data: { links } })).ok()).toBeTruthy();
  expect((await request.put('/api/kanji/introduced', { data: { kanji: ['夜', '明'], introduced: true } })).ok()).toBeTruthy();
  expect((await request.post('/api/test/kanji-due')).ok()).toBeTruthy();
}

test('a kanji’s due sides asked together, each graded on its own, a miss practised again; writing another day', async ({ page, request }, testInfo) => {
  await introduced(request);
  await page.goto('/#/');
  // Home shows kanji review as a tile beside word review, the same shape.
  await expect(page.getByTestId('tile-kanji-review').locator('.tile__value')).toHaveText('2');
  await page.getByTestId('tile-kanji-review').click();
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

  // Kun: one box, あか before るい (the reading 明るい uses). A wrong answer counts as Again.
  await expect(card).toHaveAttribute('data-vector', 'kun');
  await expect(page.getByLabel('Kun reading 1 of 1, before るい')).toBeVisible();
  await page.getByLabel('Kun reading 1 of 1, before るい').fill('aki');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('typed-result')).toHaveText('Not quite: you typed “あき”');
  await expect(page.getByTestId('asked-readings')).toContainText('あか.るい');
  await expect(page.getByTestId('again-note')).toBeVisible();
  // The readings behind you, the words show their kana.
  await expect(page.getByTestId('kanji-review-words')).toContainText('あかるい');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '142-kanji-review-kun-miss');
  await page.getByRole('button', { name: 'Continue' }).click();

  // 夜 (L10): meaning, then kun よる; no on side (no word reads it ヤ).
  await expect(card).toHaveAttribute('data-vector', 'meaning');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: 'Easy' }).click();
  await expect(card).toHaveAttribute('data-vector', 'kun');
  await page.getByLabel('Kun reading 1 of 1').fill('yoru');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('typed-result')).toHaveText('Correct');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '143-kanji-review-kun-right');
  await page.getByRole('button', { name: 'Good' }).click();

  // 明's kun again, as practice.
  await expect(page.getByTestId('retry-badge')).toBeVisible();
  await expect(card).toHaveAttribute('data-vector', 'kun');
  await page.getByLabel('Kun reading 1 of 1, before るい').fill('akarui');
  await page.getByRole('button', { name: 'Check' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByTestId('kanji-review-done')).toHaveText('Done: 2 kanji reviewed.');
  await shot(page, testInfo, '144-kanji-review-done');

  // Graded once each: nothing more today; writing, still new, comes another day.
  await page.goto('/#/');
  await expect(page.getByTestId('tile-kanji-review').locator('.tile__value')).toHaveText('0');
  await page.goto('/#/kanji-courses');
  await expect(page.getByTestId('kanji-review-link')).toHaveText('Kanji review: none due today');
  for (const k of ['明', '夜']) {
    await page.goto(`/#/kanji/${encodeURIComponent(k)}`);
    await expect(page.getByTestId('kanji-in-review')).toContainText('Writing: new');
    await expect(page.getByTestId('kanji-in-review')).toContainText('Meaning: next');
  }
});

test('writing alone is asked from a word in kana, as the test asks', async ({ page, request }, testInfo) => {
  await introduced(request);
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
  // 夜 from 夜 (よる), then done.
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
  await expect(review).toContainText('Writing: new · Meaning: new · Kun reading: new');
  await expect(review.getByRole('checkbox', { name: /よる/ })).toBeChecked();
  await expect(review.getByRole('checkbox', { name: /よる/ })).toHaveAccessibleName(/your words/);
  await expect(review.getByRole('checkbox', { name: /ヤ/ })).not.toBeChecked();
  // Ticked once the server has it.
  await review.getByRole('checkbox', { name: /ヤ/ }).click();
  await expect(review.getByRole('checkbox', { name: /ヤ/ })).toBeChecked();
  await expect(review.getByRole('checkbox', { name: /ヤ/ })).toHaveAccessibleName(/on by hand/);
  await expect(review).toContainText('On reading: new');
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
