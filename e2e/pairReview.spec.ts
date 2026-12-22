import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { expectNoHorizontalScroll, graduatePage, resetDb, seedWords, shot, studyDay, tab } from './helpers';

// Learning and reviewing pairs (pairs, phase 2): a set's pairs a group at a
// time (a notepad, then a check that has you type each pair in its order),
// then two review sides a day apart, as part of Today's daily review.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

/** My pairs' first group, by its first side's meaning. */
const GROUP_1: Record<string, [string, string]> = {
  'to line up': ['ならぶ', 'ならべる'],
  'to be born': ['うまれる', 'うむ'],
  'to enter': ['はいる', 'いれる'],
};

const dayQuery = () => {
  const { start, end } = studyDay();
  return `dayStart=${encodeURIComponent(start.toISOString())}&dayEnd=${encodeURIComponent(end.toISOString())}`;
};

/** These pairs learned yesterday, with their cards due now (only `sides`, the others in a week). */
async function pairsDue(request: APIRequestContext, ids: number[], sides?: string[]) {
  expect((await request.put('/api/pairs/introduced', { data: { pairs: ids, introduced: true } })).ok()).toBeTruthy();
  // Loading the count makes their cards.
  expect((await request.get(`/api/pair-review/count?${dayQuery()}`)).ok()).toBeTruthy();
  expect((await request.post('/api/test/pairs-due', { data: { sides } })).ok()).toBeTruthy();
}

/** Types the pair whose meanings are on screen; `wrong` swaps its two sides. */
async function typePair(page: Page, wrong = false) {
  const first = (await page.getByTestId('pair-meanings').locator('dd').first().textContent())!;
  const [a, b] = GROUP_1[first];
  await page.getByRole('textbox', { name: 'Jidoushi' }).fill(wrong ? b : a);
  await page.getByRole('textbox', { name: 'Tadoushi' }).fill(wrong ? a : b);
  return first;
}

test('a group of pairs: learn them as a notepad, then type each pair in its order', async ({ page }, testInfo) => {
  await page.goto('/#/pairs');
  await page.getByTestId('pair-set').click();
  await expect(page.getByTestId('learn-group')).toHaveText('Learn group 1 of 18');
  await page.getByTestId('learn-group').click();
  await expect(page).toHaveURL(/#\/pair-sets\/1\/groups\/1$/);
  await expect(page.getByRole('heading', { name: 'Learn group 1' })).toBeVisible();
  await expect(page.getByTestId('group-place')).toHaveText('Group 1 of 18 · 3 pairs');
  const rows = page.getByTestId('pair-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('並ぶ・並べる');
  // Nothing links away in the middle of learning.
  await expect(rows.first().getByRole('link')).toHaveCount(0);
  await page.getByRole('button', { name: 'Hide pairs' }).click();
  await expect(rows.first()).not.toContainText('並ぶ');
  await rows.first().getByRole('button').first().click();
  await expect(rows.first()).toContainText('並ぶ・並べる');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '185-pair-group');

  await page.getByRole('button', { name: 'Check the group' }).click();
  await expect(page.getByRole('heading', { name: 'Group 1 check' })).toBeVisible();
  // The first pair typed the wrong way round: shown, typed once while looking, and back later.
  const missed = await typePair(page, true);
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('typed-result')).toHaveText('Not quite');
  await expect(page.getByTestId('pair-typed')).toBeVisible();
  await expect(page.getByTestId('encode-prompt')).toContainText('It comes back after 2 other pairs.');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '186-pair-check-missed');
  await typePair(page);
  await page.getByRole('button', { name: 'Typed it' }).click();
  for (let i = 0; i < 3; i++) {
    const first = await typePair(page);
    if (i === 2) expect(first).toBe(missed);
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.getByTestId('typed-result')).toHaveText('Correct');
    await page.getByRole('button', { name: 'Next' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Group 1 learned' })).toBeVisible();
  await expect(page.getByTestId('group-done')).toContainText('These pairs start review tomorrow');

  // The set now offers the next group; the first is in review.
  await page.getByRole('link', { name: 'Back to My pairs' }).click();
  await expect(page.getByTestId('learn-group')).toHaveText('Learn group 2 of 18');
  await page.getByText('All 18 groups').click();
  await expect(page.getByRole('list', { name: 'Groups' }).getByRole('listitem').first()).toContainText('· in review');
  // Today offers the next group too; nothing is due before tomorrow.
  await tab(page, 'Today').click();
  await expect(page.getByTestId('learn-pairs')).toContainText('My pairs · group 2');
  await expect(page.getByTestId('due-pairs')).toHaveText('0 pairs');
});

test('pair review: the pair to its meanings, and its meanings to the pair, typed in its order', async ({ page, request }, testInfo) => {
  await pairsDue(request, [1, 2], ['meaning']);
  await page.goto('/#/pairs');
  await expect(page.getByTestId('review-pairs')).toHaveText('Review 2 pairs');
  await page.getByTestId('review-pairs').click();
  await expect(page).toHaveURL(/#\/pair-review$/);
  const card = page.getByTestId('pair-review-card');
  await expect(card).toHaveAttribute('data-side', 'meaning');
  await expect(card.getByTestId('pair-shown')).toContainText('並ぶ');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '187-pair-review-meaning');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(page.getByTestId('pair-review-answer')).toContainText('to line (things) up');
  await page.getByRole('button', { name: /^Good/ }).click();
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: /^Good/ }).click();
  await expect(page.getByTestId('pair-review-done')).toHaveText('Done: 2 pairs reviewed.');

  // The other side, on another day: type the pair; a miss comes back as practice.
  await resetDb(request);
  await pairsDue(request, [3], ['pair']);
  await page.goto('/#/pairs');
  await page.getByTestId('review-pairs').click();
  await expect(card).toHaveAttribute('data-side', 'pair');
  await expect(page.getByTestId('pair-meanings')).toContainText('to enter');
  await page.getByRole('textbox', { name: 'Jidoushi' }).fill('いれる');
  await page.getByRole('textbox', { name: 'Tadoushi' }).fill('はいる');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('typed-result')).toHaveText('Not quite');
  await expect(page.getByTestId('pair-shown')).toContainText('入る');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '188-pair-review-typed');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByTestId('retry-badge')).toBeVisible();
  await page.getByRole('textbox', { name: 'Jidoushi' }).fill('hairu');
  await page.getByRole('textbox', { name: 'Tadoushi' }).fill('ireru');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('typed-result')).toHaveText('Correct');
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByTestId('pair-review-done')).toHaveText('Done: 1 pair reviewed.');
});

test('the daily review goes from words on to pairs', async ({ page, request }) => {
  await seedWords(request, { unknown: 4 });
  await graduatePage(request, 3);
  await request.post('/api/test/make-due');
  await pairsDue(request, [1]);
  await page.goto('/');
  const review = page.getByTestId('daily-review');
  await expect(review.getByTestId('due-words')).toHaveText('3 words');
  await expect(review.getByTestId('due-pairs')).toHaveText('1 pair');
  await expect(page.getByTestId('start-review')).toHaveText('Start review: 4');
  await expect(page.getByTestId('start-review')).toHaveAttribute('href', '#/review?then=pairs');
  await expect(review.getByRole('link', { name: 'Only pairs' })).toHaveAttribute('href', '#/pair-review');
  await expect(review.getByRole('link', { name: 'Only words' })).toHaveAttribute('href', '#/review');

  // With no words (or kanji) due, the word review goes on to the pairs.
  await resetDb(request);
  await pairsDue(request, [1]);
  await page.goto('/#/review?then=kanji,pairs');
  await expect(page.getByTestId('review-done')).toHaveText('Nothing to review right now.');
  await page.getByTestId('review-then-pairs').click();
  await expect(page).toHaveURL(/#\/pair-review$/);
  await expect(page.getByTestId('pair-review-card')).toBeVisible();
  // Its pairs are part of Today's tab.
  await expect(tab(page, 'Today')).toHaveAttribute('aria-current', 'page');
});
