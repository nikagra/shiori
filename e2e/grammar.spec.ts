import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, openStudy, resetDb, shot } from './helpers';

// The grammar map (Mikita, 1 Jan 2027): building blocks, then families by what
// you want to say, each point with how it attaches, examples, what not to mix
// it up with, and your state. Under Study; Reading's notes and the dictionary
// lead to it too.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

test('Grammar: the map, a family side by side, a point and a block, and your state', async ({ page }, testInfo) => {
  await page.goto('/#/');
  await openStudy(page, 'Grammar');
  await expect(page.getByRole('region', { name: 'Building blocks' }).getByTestId('grammar-family').first()).toContainText('Verb forms');
  const reasons = page.getByTestId('grammar-family').filter({ hasText: 'Reasons' });
  await expect(reasons).toContainText('0 of 6');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '220-grammar-map');

  // A family: its points side by side, each with how it differs.
  await reasons.click();
  await expect(page).toHaveURL(/#\/grammar\/reasons$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reasons');
  const rows = page.getByTestId('grammar-family-points').getByTestId('grammar-point-row');
  await expect(rows.first()).toContainText('～から');
  await expect(rows.nth(1)).toContainText('～ので');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '221-grammar-family');

  // A point: how it attaches to each kind of word, examples, what not to mix it up with.
  await rows.nth(1).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('～ので');
  await expect(page.getByRole('link', { name: '‹ Reasons' })).toBeVisible();
  await expect(page.getByTestId('grammar-forms')).toContainText('Noun');
  await expect(page.getByTestId('grammar-examples')).toContainText('The train is late because of the rain.');
  await expect(page.getByTestId('grammar-compare')).toContainText('～から');
  // At school, then known: it stays so and the family counts it.
  const state = page.getByTestId('grammar-state');
  await expect(state.getByRole('button', { name: 'Not yet' })).toHaveAttribute('aria-pressed', 'true');
  await state.getByRole('button', { name: 'At school' }).click();
  await expect(state.getByRole('button', { name: 'At school' })).toHaveAttribute('aria-pressed', 'true');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '222-grammar-point');
  await page.reload();
  await expect(page.getByTestId('grammar-state').getByRole('button', { name: 'At school' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('grammar-state').getByRole('button', { name: 'I know it' }).click();
  await expect(page.getByTestId('grammar-state').getByRole('button', { name: 'I know it' })).toHaveAttribute('aria-pressed', 'true');

  // The part of the form that is a block leads to it, and the block lists what is built on it.
  await page.getByTestId('grammar-block-link').filter({ hasText: '+ な + ので' }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('な before ので, のに, んです');
  await expect(page.getByTestId('grammar-used-in')).toContainText('～ので');
  await page.goto('/#/grammar/v-te');
  await expect(page.getByTestId('grammar-used-in')).toContainText('～てから');
  await expect(page.getByTestId('grammar-forms')).toContainText('読む → 読んで');
  await shot(page, testInfo, '223-grammar-block');

  await page.goto('/#/grammar/reasons');
  await expect(page.getByTestId('grammar-family-points').getByTestId('grammar-point-row').nth(1).getByTestId('grammar-state-mark')).toHaveText('Known');
  await page.goto('/#/grammar');
  await expect(page.getByTestId('grammar-family').filter({ hasText: 'Reasons' })).toContainText('1 of 6');
  await page.goto('/#/study');
  await expect(page.getByRole('region', { name: 'Grammar' })).toContainText(/1 of \d+ known/);

  // The map's search, by pattern and by English.
  await page.goto('/#/grammar');
  await page.getByTestId('grammar-search').fill('because');
  await expect(page.getByTestId('grammar-found')).toContainText('～から');
  await page.getByTestId('grammar-search').fill('ために');
  await expect(page.getByTestId('grammar-found').getByTestId('grammar-point-row').first()).toContainText('～ために');
});

test('Grammar: the dictionary finds a point, and a reading note opens it over the page', async ({ page, request }, testInfo) => {
  await page.goto('/#/dict?q=ために');
  await expect(page.getByTestId('dict-grammar').getByTestId('grammar-point-row').first()).toContainText('～ために');

  const chapter = {
    kind: 'manga',
    work: 'Test manga',
    volume: 1,
    chapter: 1,
    title: 'Rain',
    pages: [
      {
        label: '1',
        bubbles: [
          {
            text: '雨[あめ]だから、帰[かえ]ると言[い]われた',
            translation: 'I was told to go home because of the rain.',
            words: [],
            grammar: [
              { pattern: '～から', level: 'N5', note: 'because …' },
              { pattern: '言われた', level: 'N4', note: 'passive: I was told', point: 'v-pass' },
              { pattern: 'AというよりB', level: 'N3', note: 'rather than A, B' },
            ],
          },
        ],
      },
    ],
  };
  expect((await request.post('/api/reading/chapters', { data: { chapters: [chapter] } })).ok()).toBeTruthy();
  await page.goto('/#/reading');
  await page.getByTestId('reading-continue').click();
  await expect(page).toHaveURL(/#\/reading\/\d+\?page=1$/);
  const at = page.url();
  // ～から is found by its pattern, 言われた by the point it names; AというよりB isn't on the map.
  await expect(page.getByTestId('reading-grammar-link')).toHaveText(['～から', '言われた']);
  await page.getByTestId('reading-grammar-link').nth(1).click();
  const sheet = page.locator('[data-dict-sheet]');
  await expect(sheet.getByRole('heading', { level: 1 })).toHaveText('Passive form');
  expect(page.url()).toBe(at);
  await shot(page, testInfo, '224-grammar-sheet');
  // Inside the sheet, a block link moves within it.
  await sheet.getByTestId('grammar-block-link').first().click();
  await expect(sheet.getByRole('heading', { level: 1 })).toHaveText('Verb groups');
  expect(page.url()).toBe(at);
  // Up to its family, still in the sheet; there Back goes back in the sheet, not to the map.
  await sheet.getByRole('link', { name: '‹ Verb forms' }).click();
  await expect(sheet.getByRole('heading', { level: 1 })).toHaveText('Verb forms');
  await sheet.getByRole('button', { name: '‹ Back' }).click();
  await expect(sheet.getByRole('heading', { level: 1 })).toHaveText('Verb groups');
  expect(page.url()).toBe(at);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(page.getByTestId('reading-bubble')).toBeVisible();
});
