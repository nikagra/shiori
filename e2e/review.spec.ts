import { expect, test, type APIRequestContext } from '@playwright/test';
import { expectNoHorizontalScroll, graduatePage, listId, resetDb, seedWords, shot, typeItOnce, type PageWord } from './helpers';

let words: PageWord[] = [];

test.beforeEach(async ({ request }) => {
  await resetDb(request);
  await seedWords(request, { unknown: 4 });
  words = (await graduatePage(request, 4)).words;
});

// Pretend a day has passed, for all cards or one direction only.
const makeDue = (request: APIRequestContext, direction?: 'jp_en' | 'en_jp') =>
  request.post(`/api/test/make-due${direction ? `?direction=${direction}` : ''}`);

const byPrompt = (text: string) => words.find((w) => (w.kanji ?? w.kana) === text.trim() || w.coreMeaning === text.trim())!;

test('review both directions with honest grading', async ({ page, request }, testInfo) => {
  await makeDue(request);
  await page.goto('/');
  // 4 words × 2 directions are due, but only one direction per word per day.
  await expect(page.getByTestId('due-words')).toHaveText('4 words');
  await page.getByTestId('start-review').click();

  const graded: string[] = [];
  // Four cards, plus the missed one again today: five in all.
  for (let i = 0; i < 5; i++) {
    const card = page.getByTestId('review-card');
    // Wait for the next card before reading it.
    await expect(page.getByText(new RegExp(`^${i + 1} / ${graded.includes('wrong') ? 5 : 4}$`))).toBeVisible();
    const direction = (await card.getAttribute('data-direction'))!;
    if (await page.getByTestId('retry-badge').isVisible()) {
      // The missed card, again today: right this time, and that's all it asks.
      await expect(page.getByTestId('grade-intervals')).toHaveCount(0);
      await page.getByLabel('Answer in kana').fill(byPrompt(await card.locator('.prompt-meaning').innerText()).kana);
      await page.getByRole('button', { name: 'Check' }).click();
      await expectNoHorizontalScroll(page);
      await shot(page, testInfo, '26-review-retry');
      await page.getByRole('button', { name: 'Got it' }).click();
      graded.push('retry');
      continue;
    }
    if (direction === 'jp_en') {
      const word = byPrompt((await card.locator('.jp-word__written').getAttribute('data-written'))!);
      // Grades stay hidden until the answer is revealed.
      await expect(page.getByRole('button', { name: 'Good' })).toHaveCount(0);
      if (i === 0) await shot(page, testInfo, '20-review-reading-prompt');
      await page.getByRole('button', { name: 'Show answer' }).click();
      await expect(card.locator('.meaning__core')).toContainText(word.coreMeaning);
      // A line under the buttons says when the word would come back after each grade.
      await expect(page.getByTestId('grade-intervals').locator(':scope > span')).toHaveText(Array(4).fill(/^~\d+(\.\d)?(m|h|d|w|mo|y)$/));
      // The number, not the tilde before it, sits under the middle of its button.
      const offsets = await page.getByTestId('grade-intervals').evaluate((row) => {
        const buttons = [...row.previousElementSibling!.querySelectorAll('button')];
        return [...row.children].map((cell, i) => {
          const range = document.createRange();
          range.selectNode(cell.lastChild!);
          const number = range.getBoundingClientRect();
          const button = buttons[i].getBoundingClientRect();
          return Math.abs(number.left + number.width / 2 - (button.left + button.width / 2));
        });
      });
      for (const offset of offsets) expect(offset).toBeLessThan(1);
      if (graded.length === 0) await shot(page, testInfo, '21-review-reading-answer');
      await page.getByRole('button', { name: 'Good' }).click();
    } else {
      const word = byPrompt(await card.locator('.prompt-meaning').innerText());
      if (!graded.includes('wrong')) {
        await page.getByLabel('Answer in kana').fill('ちがう');
        await page.getByRole('button', { name: 'Check' }).click();
        await expect(page.getByTestId('typed-result')).toContainText('Not quite');
        // A wrong answer can only be graded Again (unless it was a typo).
        await expect(page.getByRole('button', { name: 'Good' })).toHaveCount(0);
        await expectNoHorizontalScroll(page);
        await expect(page.getByTestId('again-note')).toContainText(/^Counted as Again: back in ~\d/);
        await shot(page, testInfo, '22-review-typed-wrong');
        await page.getByRole('button', { name: 'Continue' }).click();
        // Type it once while looking at it; it comes back later in this session.
        await expect(page.getByTestId('encode-prompt')).toContainText(/comes back after|Then it comes back/);
        await shot(page, testInfo, '27-review-type-it-once');
        await typeItOnce(page, word.kana);
        graded.push('wrong');
        continue;
      }
      await page.getByLabel('Answer in kana').fill(word.kana);
      await page.getByRole('button', { name: 'Check' }).click();
      await expect(page.getByTestId('typed-result')).toHaveText('Correct');
      await page.getByRole('button', { name: 'Good' }).click();
    }
    graded.push(direction);
  }
  await expect(page.getByTestId('review-done')).toHaveText('Done: 4 reviewed.');
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(page.getByTestId('due-words')).toHaveText('0 words');
  await expect(page.getByTestId('review-none')).toBeVisible();
});

test('peeking at the page caps the grade at Hard', async ({ page, request }, testInfo) => {
  await makeDue(request);
  await page.goto('/#/review');
  await page.getByRole('button', { name: /Where did I learn this/ }).click();
  await expect(page.getByRole('region', { name: 'Page hint' })).toBeVisible();
  // The word itself stays hidden in the hint.
  await expect(page.locator('.page-cell--current .page-cell__word--hidden')).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '23-review-hint');

  const card = page.getByTestId('review-card');
  if ((await card.getAttribute('data-direction')) === 'jp_en') {
    await page.getByRole('button', { name: 'Show answer' }).click();
  } else {
    const word = byPrompt(await card.locator('.prompt-meaning').innerText());
    await page.getByLabel('Answer in kana').fill(word.kana);
    await page.getByRole('button', { name: 'Check' }).click();
  }
  await expect(page.getByRole('button', { name: 'Good' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Easy' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Hard' })).toBeEnabled();

  // The guide to the grades is one tap away.
  await page.getByRole('link', { name: 'How grading works' }).click();
  await expect(page).toHaveURL(/#\/settings\/grading$/);
  const grading = page.getByRole('region', { name: 'Grading' });
  await expect(grading).toBeInViewport();
  await shot(page, testInfo, '24-settings-grading');

  // Once you know what the grades do, the line can go (on every device).
  await grading.getByLabel('Show when each grade brings the word back').uncheck();
  await expect.poll(async () => (await (await request.get('/api/study')).json()).showIntervals).toBe(false);
  await page.goto('/#/review');
  await page.getByRole('button', { name: /Show answer|Check/ }).first().waitFor();
  if ((await card.getAttribute('data-direction')) === 'jp_en') await page.getByRole('button', { name: 'Show answer' }).click();
  else {
    await page.getByLabel('Answer in kana').fill(byPrompt(await card.locator('.prompt-meaning').innerText()).kana);
    await page.getByRole('button', { name: 'Check' }).click();
  }
  await expect(page.getByRole('button', { name: 'Good' })).toBeVisible();
  await expect(page.getByTestId('grade-intervals')).toHaveCount(0);
});

test('a missed card comes back today until it is right once, without more grades', async ({ page, request }) => {
  await resetDb(request);
  await seedWords(request, { unknown: 1 });
  await graduatePage(request, 1);
  await makeDue(request, 'jp_en');
  await page.goto('/#/review');
  let posts = 0;
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/api\/review\//.test(r.url())) posts++;
  });
  await page.getByRole('button', { name: 'Don’t know' }).click();
  // A meaning edited on the answer is the one the card comes back with.
  const card = page.getByTestId('review-card');
  await card.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Core meaning').fill('my own meaning');
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(card.locator('.meaning__core')).toContainText('my own meaning');
  await page.getByRole('button', { name: 'Continue' }).click();
  const kana = await page.getByTestId('encode-prompt').locator('[lang="ja"]').innerText();
  await expect(page.getByTestId('encode-prompt')).toContainText('Then it comes back.');
  // A missed word may need a new way in: a memory hook, written right here.
  await page.getByRole('button', { name: 'Write a memory hook' }).click();
  const hook = page.getByRole('region', { name: 'Memory hook' });
  await hook.getByLabel(/Memory hook for/).fill('a story that sounds like it');
  // Not saved by hand: finishing the typing saves it, so it isn't lost.
  await typeItOnce(page, kana);
  // Again, straight away (nothing else is left): practice, so no grades or intervals.
  await expect(page.getByTestId('retry-badge')).toBeVisible();
  await expect(page.getByTestId('dont-know-hint')).toHaveCount(0);
  // Nothing is graded, so the page hint (which caps the grade) isn't offered.
  await expect(page.getByRole('button', { name: /Where did I learn this/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(card.locator('.meaning__core')).toContainText('my own meaning');
  await expect(card.getByTestId('hook')).toContainText('a story that sounds like it');
  await expect(page.getByRole('button', { name: 'Good' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Missed' }).click();
  await typeItOnce(page, kana);
  await expect(page.getByText('3 / 3')).toBeVisible();
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByTestId('review-done')).toHaveText('Done: 1 reviewed.');
  expect(posts).toBe(1);
  // After review, the misses can be practised once more while they are fresh (Mikita, 15 Nov).
  await page.getByRole('link', { name: 'Practise today’s misses' }).click();
  await expect(page.getByRole('heading', { name: 'Practise · Today’s misses' })).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '2');
  const words = (await (await request.get(`/api/lists/${await listId(request, 'Manga')}/words`)).json()) as { hook: string | null }[];
  expect(words.map((w) => w.hook)).toContain('a story that sounds like it');
});

test('a missed card does not use up the cards still to load', async ({ page, request }) => {
  await makeDue(request, 'jp_en');
  // As if the queue held 2 more cards than this first batch.
  await page.route('**/api/review?*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, total: body.total + 2 } });
  });
  await page.goto('/#/review');
  await page.getByRole('button', { name: 'Don’t know' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await typeItOnce(page, await page.getByTestId('encode-prompt').locator('[lang="ja"]').innerText());
  for (let i = 0; i < 4; i++) {
    await expect(page.getByText(new RegExp(`^${i + 2} / 5$`))).toBeVisible();
    await page.getByRole('button', { name: 'Show answer' }).click();
    await page.getByRole('button', { name: i === 3 ? 'Got it' : 'Good' }).click();
  }
  await expect(page.getByTestId('review-done')).toHaveText('Done: 4 reviewed.');
  await expect(page.getByRole('button', { name: 'Continue with the next 2' })).toBeVisible();
});

test('a typo can be counted as correct, from the menu beside Continue', async ({ page, request }, testInfo) => {
  await makeDue(request, 'en_jp');
  await page.goto('/#/review');
  await expect(page.getByTestId('review-card')).toHaveAttribute('data-direction', 'en_jp');
  await page.getByLabel('Answer in kana').fill('x');
  await page.getByRole('button', { name: 'Check' }).click();
  // Continue is one tap; the rarer ways to count it sit behind the arrow beside it.
  const arrow = page.getByRole('button', { name: 'Other ways to count it' });
  await expect(arrow).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: /It was a typo/ })).toHaveCount(0);
  await arrow.click();
  await expect(arrow).toHaveAttribute('aria-expanded', 'true');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '200-continue-menu');
  await page.getByRole('button', { name: /It was a typo/ }).click();
  await expect(page.getByTestId('typed-result')).toHaveText('Counted as correct');
  await expect(page.getByRole('button', { name: 'Good' })).toBeEnabled();
});

test('a near miss is sent as Again that doesn’t count towards a leech, then typed once', async ({ page, request }) => {
  await makeDue(request, 'en_jp');
  await page.goto('/#/review');
  await page.getByLabel('Answer in kana').fill('x');
  await page.getByRole('button', { name: 'Check' }).click();
  const sent = page.waitForRequest('**/api/review/*');
  await expect(page.getByTestId('almost')).toHaveCount(0);
  // From the keyboard too: Enter on the focused arrow opens the menu.
  await page.getByRole('button', { name: 'Other ways to count it' }).focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('almost').click();
  expect((await sent).postDataJSON()).toMatchObject({ rating: 1, almost: true });
  await expect(page.getByTestId('encode-prompt')).toBeVisible();
});

test('a slow save says so, and a failed one keeps the answer to send again', async ({ page, request }, testInfo) => {
  await makeDue(request, 'jp_en');
  await page.goto('/#/review');
  await page.getByRole('button', { name: 'Show answer' }).click();
  // First try: slow, then the connection drops.
  let tries = 0;
  await page.route('**/api/review/*', async (route) => {
    tries++;
    if (tries > 1) return route.continue();
    await new Promise((r) => setTimeout(r, 3000));
    await route.abort('connectionreset');
  });
  await page.getByRole('button', { name: 'Good' }).click();
  await expect(page.getByTestId('saving')).toHaveText('Saving…');
  await expect(page.getByRole('button', { name: 'Good' })).toBeDisabled();
  await expect(page.getByTestId('save-error')).toContainText('the server could not be reached');
  await expect(page.getByTestId('saving')).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '25-review-save-failed');
  // The answer is still there: tapping the grade again sends it.
  await page.getByRole('button', { name: 'Good' }).click();
  await expect(page.getByText('2 / 4')).toBeVisible();
  expect(tries).toBe(2);
});

test('edit a core meaning from the answer', async ({ page, request }) => {
  await makeDue(request, 'jp_en');
  await page.goto('/#/review');
  const card = page.getByTestId('review-card');
  await expect(card).toHaveAttribute('data-direction', 'jp_en');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await card.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Core meaning').fill('my own meaning');
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(card.locator('.meaning__core')).toContainText('my own meaning');
});
