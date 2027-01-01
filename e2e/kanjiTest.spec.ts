import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { expectNoHorizontalScroll, resetDb, shot } from './helpers';

// Kanji test practice (#/kanji-test). The end-to-end dictionary has only a
// few kanji (日 本 学 明 物 校 構 食 夜); of the test kanji, 明 (L2), 夜 (L10)
// and 物 (L16) have entries.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

/** A kanji vocab list with 明るい and 夜, as the class's would be. */
async function kanjiVocab(request: APIRequestContext) {
  expect((await request.post('/api/lists', { data: { name: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  const text = '明るい/あかるい - bright\n夜/よる - night\nねこ - cat';
  expect((await request.post('/api/import', { data: { text, list: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
}

/** Only these lessons picked for practice. */
async function pickLessons(page: Page, lessons: number[]) {
  const toggle = page.getByRole('button', { name: /^Pick (all|none)$/ });
  if ((await toggle.innerText()) === 'Pick all') await toggle.click();
  await page.getByRole('button', { name: 'Pick none' }).click();
  for (const n of lessons) await page.getByTestId('kanji-lesson').nth(n - 1).getByRole('checkbox').check();
}

/** "2026-12-26": `days` from today. */
function inDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** A new test of the lessons picked. */
async function addTest(page: Page, name: string, days: number) {
  await page.getByRole('button', { name: 'New test' }).click();
  const form = page.getByRole('form', { name: 'New test' });
  await form.getByLabel('Name').fill(name);
  await form.getByLabel('Date').fill(inDays(days));
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/kanji-tests') && r.request().method() === 'POST');
  await form.getByRole('button', { name: 'Add test' }).click();
  expect((await saved).ok()).toBeTruthy();
}

/** Only these kinds of question. */
async function pickKinds(page: Page, kinds: string[]) {
  for (const kind of ['Reading', 'Writing', 'Look-alikes', 'Meaning']) {
    const chip = page.getByRole('button', { name: kind, exact: true });
    if ((await chip.getAttribute('aria-pressed')) === 'true' !== kinds.includes(kind)) await chip.click();
  }
}

test('the lessons, kanji for later, and reading practice that names the detail you missed', async ({ page, request }, testInfo) => {
  await kanjiVocab(request);
  // Test practice is on the Kanji screen.
  await page.goto('/#/kanji-courses');
  await page.getByTestId('kanji-test-card').getByRole('link', { name: 'Practise kanji' }).click();
  await expect(page).toHaveURL(/#\/kanji-test$/);
  await expect(page.getByTestId('kanji-lesson')).toHaveCount(20);
  await expect(page.getByLabel('Words from')).toHaveValue(/\d+/);
  await expect(page.getByText('2 words written with kanji, in Sakura Kanji Vocab or linked to a lesson.')).toBeVisible();

  await expect(page.getByText('No tests yet. A new test covers the lessons you pick below.')).toBeVisible();

  // Lessons 2 and 10: 明るい and 夜 are asked, with every kanji's meaning.
  await pickLessons(page, [2, 10]);
  await expect(page.getByTestId('kanji-test-summary')).toHaveText('26 questions on 20 kanji, from 2 words.');

  // A test of them counts down, here and on Today.
  await addTest(page, 'L2 and L10 quiz', 13);
  const quiz = page.getByTestId('kanji-test');
  await expect(quiz).toContainText('Lesson test: L2, L10');
  await expect(quiz).toContainText('Test in 13 days');
  await expect(quiz.getByTestId('kanji-test-readiness')).toHaveText('0 of 20 kanji introduced · 0 of 2 words learned · 0 of 26 questions right');
  await expect(quiz.getByRole('button', { name: 'Preparing' })).toBeDisabled();
  // 夜 for later: no questions about it, nor about 夜 the word.
  await page.getByRole('button', { name: /^夜: night, evening, now$/ }).click();
  await expect(page.getByRole('button', { name: /^夜: night, evening, later$/ })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('kanji-test-summary')).toHaveText('22 questions on 19 kanji, from 1 word.');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '120-kanji-test');

  // Still later after a reload: it's kept.
  await page.reload();
  await expect(page.getByRole('button', { name: /^夜: night, evening, later$/ })).toBeVisible();

  await pickLessons(page, [2]);
  await pickKinds(page, ['Reading']);
  await expect(page.getByTestId('kanji-test-summary')).toHaveText('1 question on 10 kanji, from 1 word.');
  await page.getByRole('button', { name: 'Start' }).click();
  const question = page.getByTestId('kanji-question');
  await expect(question).toHaveAttribute('data-kind', 'reading');
  await expect(question).toContainText('明るい');
  await page.getByLabel('Answer in kana').fill('あがるい');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('kanji-result')).toHaveText('You typed “あがるい”. Look at the dakuten (か or が, は or ば or ぱ).');
  await expect(question.getByTestId('kanji-strip')).toContainText('bright');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '121-kanji-reading-miss');
  // A kanji in the answer opens in the dictionary sheet; the question waits underneath.
  await question.getByTestId('kanji-strip').getByRole('link', { name: /^Kanji 明/ }).click();
  await expect(page.getByRole('dialog', { name: 'Dictionary' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Dictionary' })).toContainText('bright');
  await page.getByRole('button', { name: 'Close the dictionary' }).click();
  await expect(page.getByTestId('kanji-result')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next' })).toBeFocused();
  await page.getByRole('button', { name: 'Next' }).click();

  // The miss comes back until it's right.
  await expect(page.getByText('Reading · again')).toBeVisible();
  await page.getByLabel('Answer in kana').fill('akarui');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('kanji-result')).toHaveText('Correct');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Done. You missed 1 question the first time.')).toBeVisible();
  await expect(page.getByTestId('missed-kanji').getByRole('link')).toHaveText(['明']);
  await shot(page, testInfo, '122-kanji-test-done');

  // Weakest first knows about the miss: it was saved.
  const stats = (await (await request.get('/api/kanji-test')).json()) as { stats: Record<string, { misses: number }> };
  expect(Object.values(stats.stats)).toEqual([{ misses: 1, rights: 0 }]);

  // The missed ones, again: a new go, from the first question.
  await page.getByRole('button', { name: 'Practise the missed ones' }).click();
  await expect(question).toHaveAttribute('data-kind', 'reading');
  await expect(question).toContainText('明るい');
  await page.getByLabel('Answer in kana').fill('akarui');
  await page.getByRole('button', { name: 'Check' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Done, all 1 question right the first time.')).toBeVisible();

  await page.goto('/#/');
  await expect(page.getByTestId('kanji-test-card')).toContainText('L2 and L10 quiz');
  await expect(page.getByTestId('kanji-test-card')).toContainText('Test in 13 days');
});

test('lesson and summary tests: Prepare picks their lessons, Today counts down to the nearest', async ({ page, request }, testInfo) => {
  await kanjiVocab(request);
  await page.goto('/#/kanji-test');
  // No test yet: every lesson is picked, as before.
  await expect(page.getByTestId('kanji-test-summary')).toContainText('on 200 kanji');
  await page.goto('/#/');
  await expect(page.getByTestId('kanji-test-card')).toHaveCount(0);

  await page.goto('/#/kanji-test');
  await addTest(page, 'N4 summary', 30);
  await pickLessons(page, [2]);
  await addTest(page, 'L2 test', 3);
  const tests = page.getByTestId('kanji-test');
  // By date; the one whose lessons are picked is the one prepared for.
  await expect(tests.nth(0)).toContainText('L2 test');
  await expect(tests.nth(0)).toContainText('Lesson test: L2');
  await expect(tests.nth(0).getByRole('button', { name: 'Preparing' })).toBeVisible();
  await expect(tests.nth(1)).toContainText('Summary test: L1–L20');
  await expect(tests.nth(1)).toContainText('Test in 30 days');
  await expect(page.getByTestId('kanji-lesson').nth(1).getByTestId('lesson-readiness')).toHaveText('0 of 10 kanji introduced · 0 of 1 word learned · 0 of 13 questions right');

  // Prepare picks the summary's lessons; picking another lesson stops preparing for it.
  await tests.nth(1).getByRole('button', { name: 'Prepare' }).click();
  await expect(page.getByTestId('kanji-test-summary')).toContainText('on 200 kanji');
  await expect(tests.nth(1).getByRole('button', { name: 'Preparing' })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '127-kanji-tests');
  await page.getByTestId('kanji-lesson').nth(0).getByRole('checkbox').uncheck();
  await expect(tests.nth(1).getByRole('button', { name: 'Prepare' })).toBeEnabled();

  // Edit: its lessons become the ones picked (L2 to L20 now), the name changes.
  await tests.nth(1).getByRole('button', { name: 'Edit' }).click();
  const form = page.getByRole('form', { name: 'Edit N4 summary' });
  await expect(form.getByTestId('kanji-test-form-lessons')).toHaveText('Summary test: the 20 lessons picked below (L1–L20).');
  await page.getByTestId('kanji-lesson').nth(0).getByRole('checkbox').uncheck();
  await expect(form.getByTestId('kanji-test-form-lessons')).toHaveText('Summary test: the 19 lessons picked below (L2–L20).');
  await form.getByLabel('Name').fill('N4 summary L2–L20');
  await shot(page, testInfo, '128-kanji-test-edit');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(tests.nth(1)).toContainText('Summary test: L2–L20');

  // Today counts down to the nearest; its link prepares for it.
  await page.goto('/#/');
  const card = page.getByTestId('kanji-test-card');
  await expect(card).toContainText('L2 test');
  await expect(card).toContainText('Test in 3 days');
  await card.getByRole('link', { name: 'Practise kanji' }).click();
  await expect(page.getByTestId('kanji-test-summary')).toContainText('on 10 kanji');
  await expect(page.getByTestId('kanji-test').nth(0).getByRole('button', { name: 'Preparing' })).toBeVisible();

  // A link to a test that isn't the nearest prepares for that one; an unknown test, for the nearest.
  const summary = ((await (await request.get('/api/kanji-tests')).json()) as { id: number; name: string }[]).find((t) => t.name === 'N4 summary L2–L20')!;
  await page.goto(`/#/kanji-test?test=${summary.id}`);
  await expect(page.getByTestId('kanji-test-summary')).toContainText('on 190 kanji');
  await expect(page.getByTestId('kanji-test').nth(1).getByRole('button', { name: 'Preparing' })).toBeVisible();
  await page.goto('/#/kanji-test?test=9999');
  await expect(page.getByTestId('kanji-test-summary')).toContainText('on 10 kanji');

  // Deleted, the summary is next.
  page.once('dialog', (d) => d.accept());
  await page.getByTestId('kanji-test').nth(0).getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('form', { name: 'Edit L2 test' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByTestId('kanji-test')).toHaveCount(1);
  await page.goto('/#/');
  await expect(page.getByTestId('kanji-test-card')).toContainText('N4 summary L2–L20');
});

test('look-alikes, writing and meanings', async ({ page, request }, testInfo) => {
  await kanjiVocab(request);
  await page.goto('/#/kanji-test');
  await pickLessons(page, [10]);
  await pickKinds(page, ['Look-alikes']);
  await page.getByRole('button', { name: 'Start' }).click();
  const question = page.getByTestId('kanji-question');
  await expect(question).toHaveAttribute('data-kind', 'lookalike');
  await expect(question).toContainText('よる');
  // The sample dictionary's only kanji sharing a part with 夜 is 校 (亠).
  const choices = question.getByRole('group', { name: 'Spellings' }).getByRole('button');
  await expect(choices).toHaveCount(2);
  await choices.filter({ hasText: '校' }).click();
  await expect(page.getByTestId('kanji-result')).toHaveText('It’s 夜');
  const answer = question.getByRole('region', { name: 'Kanji in the answer and your pick' });
  await expect(answer).toContainText('night');
  await expect(answer.locator('.kanji-strip__item').filter({ hasText: '校' })).toContainText('Your pick');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '123-kanji-lookalike-miss');
  await page.getByRole('button', { name: 'Next' }).click();
  await choices.filter({ hasText: '夜' }).click();
  await expect(page.getByTestId('kanji-result')).toHaveText('Correct');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Back to the lessons' }).click();

  // Writing: the reading, then the kanji to check your paper against.
  await pickKinds(page, ['Writing']);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(question).toHaveAttribute('data-kind', 'writing');
  await expect(question).not.toContainText('夜');
  await expect(question.getByTestId('writing-prompt')).toHaveAttribute('aria-label', '[よる]');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(question.locator('.kanji-question__word')).toHaveText('夜');
  await page.getByRole('button', { name: 'Knew it' }).click();
  await page.getByRole('button', { name: 'Back to the lessons' }).click();

  // Meaning: a kanji alone, then its meanings and readings.
  await pickLessons(page, [16]);
  await pickKinds(page, ['Meaning']);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(question).toHaveAttribute('data-kind', 'meaning');
  for (let i = 0; i < 10; i++) {
    await page.getByRole('button', { name: 'Show answer' }).click();
    if ((await question.locator('.kanji-question__kanji').innerText()) === '物') {
      await expect(question.getByTestId('kanji-strip')).toContainText('thing');
      await shot(page, testInfo, '124-kanji-meaning');
    }
    await page.getByRole('button', { name: 'Knew it' }).click();
  }
  await expect(page.getByText('Done, all 10 questions right the first time.')).toBeVisible();
});

test("the answer shows every kanji in the word, not only the ones asked about, with the test's lesson", async ({ page, request }, testInfo) => {
  expect((await request.post('/api/lists', { data: { name: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  expect((await request.post('/api/import', { data: { text: '夜明け/よあけ - dawn', list: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  await page.goto('/#/kanji-test');
  // Only lesson 2 (明): 夜 is from lesson 10, but it's in the word.
  await pickLessons(page, [2]);
  await pickKinds(page, ['Writing']);
  await page.getByRole('button', { name: 'Start' }).click();
  // The sample dictionary has no 夜明け, so its reading can't be split per kanji: both are boxes (test/kanjiTest.test.ts has 過去, split).
  await expect(page.getByTestId('writing-prompt')).toHaveAttribute('aria-label', '[よあ]け');
  await page.getByRole('button', { name: 'Show answer' }).click();
  // 明 was asked (set apart); 夜 is on the test too, in lesson 10.
  const items = page.getByTestId('kanji-question').getByRole('region', { name: 'Kanji in the answer' }).locator('.kanji-strip__item');
  await expect(items.locator('.kanji-strip__char')).toHaveText(['夜', '明']);
  await expect(items.nth(0)).toContainText('Test L10');
  await expect(items.nth(0)).not.toHaveClass(/is-marked/);
  await expect(items.nth(1)).toContainText('Test L2');
  await expect(items.nth(1)).toHaveClass(/is-marked/);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '125-kanji-answer-all-kanji');
});

test('a Writing question boxes the kanji you should know, and writes out the others', async ({ page, request }, testInfo) => {
  expect((await request.post('/api/lists', { data: { name: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  expect((await request.post('/api/import', { data: { text: '食べ物/たべもの - food', list: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  const start = async () => {
    await page.goto('/#/kanji-test');
    await page.reload();
    // Lesson 16 has 物; 食 isn't a test kanji.
    await pickLessons(page, [16]);
    await pickKinds(page, ['Writing']);
    await page.getByRole('button', { name: 'Start' }).click();
  };
  const prompt = page.getByTestId('writing-prompt');
  // 食 is an N5 kanji, known by default (Settings › Furigana): it's to write too.
  await start();
  await expect(prompt).toHaveAttribute('aria-label', '[た]べ[もの]');

  // Knowing no kanji: only 物, the test's, is to write.
  expect((await request.put('/api/furigana', { data: { kanjiLevel: 'none', knownKanji: '', learningKanji: '' } })).ok()).toBeTruthy();
  await start();
  await expect(prompt).toHaveAttribute('aria-label', '食べ[もの]');
  await expect(prompt.locator('.kanji-blank')).toHaveCount(1);
  await expect(prompt.locator('rt')).toHaveText(['た', 'もの']);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '126-kanji-writing-prompt');
});

test('a Writing question has squares to draw the kanji in, kept after Show answer', async ({ page, request }, testInfo) => {
  const svg = readFileSync(join(import.meta.dirname, '..', 'test', 'fixtures', 'kanjivg_05de5.svg'), 'utf8');
  await page.route('https://cdn.jsdelivr.net/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: svg }));
  expect((await request.post('/api/lists', { data: { name: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  expect((await request.post('/api/import', { data: { text: '食べ物/たべもの - food', list: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  await page.goto('/#/kanji-test');
  await pickLessons(page, [16]);
  await pickKinds(page, ['Writing']);
  await page.getByRole('button', { name: 'Start' }).click();
  // 食 is known by default, so two squares: 食 and 物.
  await expect(page.getByTestId('drawing-pad').getByRole('img')).toHaveCount(2);
  // Two squares share the width, side by side.
  const [first, second] = await Promise.all([0, 1].map((i) => page.getByTestId('drawing-pad').getByRole('img').nth(i).boundingBox()));
  expect(Math.round(first!.y)).toBe(Math.round(second!.y));
  expect(first!.width).toBeGreaterThan(150);
  await page.getByRole('button', { name: 'End' }).click();
  await page.getByRole('button', { name: 'Back to the lessons' }).click();
  // Knowing no kanji, only 物 is to write.
  expect((await request.put('/api/furigana', { data: { kanjiLevel: 'none', knownKanji: '', learningKanji: '' } })).ok()).toBeTruthy();
  await page.reload();
  await pickLessons(page, [16]);
  await pickKinds(page, ['Writing']);
  await page.getByRole('button', { name: 'Start' }).click();
  const pad = page.getByTestId('drawing-pad');
  // One square: only 物 is to write.
  const square = pad.getByRole('img', { name: /^Square 1 of 1/ });
  await expect(square).toBeVisible();
  await square.scrollIntoViewIfNeeded();
  const box = (await square.boundingBox())!;
  const stroke = async (from: [number, number], to: [number, number]) => {
    await page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
    await page.mouse.down();
    for (let i = 1; i <= 5; i++) await page.mouse.move(box.x + box.width * (from[0] + ((to[0] - from[0]) * i) / 5), box.y + box.height * (from[1] + ((to[1] - from[1]) * i) / 5));
    await page.mouse.up();
  };
  await stroke([0.2, 0.3], [0.8, 0.3]);
  await stroke([0.5, 0.1], [0.5, 0.9]);
  await stroke([0.2, 0.7], [0.8, 0.7]);
  await expect(square).toHaveAttribute('aria-label', 'Square 1 of 1: 3 strokes');
  // A stroke that runs off the square, over the page's text, selects nothing
  // and still counts as one stroke (Mikita, 8 Dec).
  await stroke([0.5, 0.5], [0.5, -0.4]);
  expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('');
  await expect(square).toHaveAttribute('aria-label', 'Square 1 of 1: 4 strokes');
  await pad.getByRole('button', { name: 'Undo' }).click();
  // One kanji to write gets a big square: 320px, or the card's whole width if narrower.
  const room = (await pad.locator('.drawing-pad__squares').boundingBox())!.width;
  expect(Math.round(box.width)).toBe(Math.round(Math.min(320, room)));
  await pad.getByRole('button', { name: 'Undo' }).click();
  await expect(square).toHaveAttribute('aria-label', 'Square 1 of 1: 2 strokes');
  // Only one square, even though the known kanji load after the question shows.
  await expect(pad.getByRole('img')).toHaveCount(1);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '127-kanji-drawing-pad');

  // The drawing stays beside the answer; the stroke order is folded away until opened.
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(square).toHaveAttribute('aria-label', 'Square 1 of 1: 2 strokes');
  const question = page.getByTestId('kanji-question');
  await expect(question.getByTestId('stroke-order')).toHaveCount(0);
  await question.getByText('Stroke order', { exact: true }).click();
  await expect(question.getByTestId('stroke-order')).toHaveCount(1);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '128-kanji-drawing-answer');
  await pad.getByRole('button', { name: 'Clear' }).click();
  await expect(square).toHaveAttribute('aria-label', 'Square 1 of 1: 0 strokes');
});

test('a go asks 20 questions, and carries on after you leave', async ({ page, request }, testInfo) => {
  await kanjiVocab(request);
  await page.goto('/#/kanji-test');
  // Lessons 2 and 10, Writing and Meaning: 22 questions.
  await pickLessons(page, [2, 10]);
  await pickKinds(page, ['Writing', 'Meaning']);
  await expect(page.getByTestId('kanji-test-summary')).toHaveText('22 questions on 20 kanji, from 2 words.');
  await expect(page.getByRole('button', { name: '20', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('kanji-go-size')).toHaveText('A go asks 20 of them: the ones you missed, then the ones not answered yet.');
  await page.getByRole('button', { name: 'Start' }).click();
  const progress = page.getByRole('progressbar', { name: 'Progress' });
  await expect(progress).toHaveAttribute('aria-valuemax', '20');

  // Two answers, then away and back: Continue carries on from the third.
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Show answer' }).click();
    await page.getByRole('button', { name: 'Knew it' }).click();
  }
  await page.goto('/#/');
  await page.goto('/#/kanji-test');
  await page.reload();
  const carryOn = page.getByRole('button', { name: 'Continue (18 of 20 left)' });
  await expect(carryOn).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start a new go' })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '129-kanji-test-continue');
  await carryOn.click();
  await expect(progress).toHaveAttribute('aria-valuenow', '2');
  await expect(progress).toHaveAttribute('aria-valuemax', '20');

  // End is a break too: the go is still there.
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: 'Missed' }).click();
  await page.getByRole('button', { name: 'End' }).click();
  // Going over the one missed doesn't replace it.
  await page.getByRole('button', { name: 'Practise the missed ones' }).click();
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: 'Knew it' }).click();
  await page.getByRole('button', { name: 'Back to the lessons' }).click();
  await page.getByRole('button', { name: 'Continue (17 of 20 left)' }).click();
  await expect(progress).toHaveAttribute('aria-valuenow', '3');

  // Starting a new go forgets it.
  await page.getByRole('button', { name: 'End' }).click();
  await page.getByRole('button', { name: 'Back to the lessons' }).click();

  // All of them in one go (the reload picked every lesson and kind again).
  await pickLessons(page, [2, 10]);
  await pickKinds(page, ['Writing', 'Meaning']);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.getByTestId('kanji-go-size')).toHaveCount(0);
  await page.getByRole('button', { name: 'Start a new go' }).click();
  await expect(progress).toHaveAttribute('aria-valuemax', '22');
  await page.getByRole('button', { name: 'End' }).click();
  await page.getByRole('button', { name: 'Back to the lessons' }).click();
  await expect(page.getByRole('button', { name: 'Continue (22 of 22 left)' })).toBeVisible();
});
