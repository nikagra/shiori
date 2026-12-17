import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, listId, resetDb, shot } from './helpers';

// Adding many words at once (#/dict/many): one word per line, each looked up
// in the end-to-end dictionary (test/fixtures/dict_sample.json), checked,
// then added with one button.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

test('paste a list, check each entry, add them all; words you have aren’t doubled', async ({ page, request }, testInfo) => {
  // 猫 is in Manga already; 犬 is yours in School.
  expect((await request.post('/api/import', { data: { text: '猫/ねこ - cat', list: 'Manga' } })).ok()).toBeTruthy();
  expect((await request.post('/api/import', { data: { text: '犬/いぬ - dog', list: 'School' } })).ok()).toBeTruthy();
  expect((await request.post('/api/dict/look-up')).ok()).toBeTruthy();
  const manga = await listId(request, 'Manga');

  await page.goto(`/#/lists/${manga}`);
  await page.getByRole('link', { name: 'Add many' }).click();
  await expect(page).toHaveURL(new RegExp(`#/dict/many\\?list=${manga}$`));
  await expect(page.getByRole('heading', { name: 'Add many words' })).toBeVisible();
  await page.getByLabel('One word per line').fill('猫\n犬\ntaberu\n\nhibernation\nzzzqx\nする\n猫\nいぬ');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '149-add-many-paste');
  await page.getByRole('button', { name: 'Look them up' }).click();

  const rows = page.getByTestId('add-many-row');
  // Blank lines and repeats are left out.
  await expect(rows).toHaveCount(7);
  await expect(page.getByLabel('To list')).toHaveValue(String(manga));
  const row = (line: string) => rows.filter({ has: page.getByRole('checkbox', { name: `Add ${line}`, exact: true }) });
  await expect(row('猫').getByTestId('add-many-note')).toHaveText('Already in Manga.');
  await expect(row('猫').getByRole('checkbox')).toBeDisabled();
  await expect(row('猫').getByRole('checkbox')).not.toBeChecked();
  // The same word written another way is added once.
  await expect(row('いぬ').getByTestId('add-many-note')).toHaveText('The same word as 犬 above.');
  await expect(row('いぬ').getByRole('checkbox')).toBeDisabled();
  await expect(row('犬').getByTestId('add-many-note')).toHaveText('You have it in School; it joins Manga with its progress.');
  await expect(row('taberu').getByTestId('add-many-note')).toHaveText('Adds 食べる: to eat');
  await expect(row('hibernation')).toContainText('冬眠');
  await expect(row('zzzqx')).toContainText('Nothing found.');
  await expect(row('zzzqx').getByRole('checkbox')).toBeDisabled();
  // する is usually written in kana, so it's added so.
  await expect(row('する').getByTestId('add-many-note')).toHaveText('Adds する (in kana): to do, to carry out, to perform');
  // A long list has the button at its end too.
  await expect(page.getByRole('button', { name: 'Add 4 words' })).toHaveCount(2);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '150-add-many-check');

  // Another entry is read first, then used: する as in to print.
  await row('する').getByText(/Pick another/).click();
  await row('する').getByRole('button', { name: /to print/ }).click();
  await row('する').getByRole('button', { name: 'Use this one' }).click();
  await expect(row('する').getByTestId('add-many-note')).toHaveText(/^Adds 刷る: to print/);
  // A word can be left out.
  await row('hibernation').getByRole('checkbox').uncheck();
  await expect(page.getByRole('button', { name: 'Add 3 words' }).first()).toBeEnabled();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '151-add-many-pick-another');

  await page.getByRole('button', { name: 'Add 3 words' }).first().click();
  await expect(page.getByTestId('add-many-result')).toHaveText('Added 2 words to Manga, put 1 word you had in other lists in it too.');
  await expect(row('犬').getByTestId('add-many-note')).toHaveText('Already in Manga.');
  // Done words are unticked; one left out can still be added after.
  await expect(page.getByRole('button', { name: 'Add 0 words' }).first()).toBeDisabled();
  await row('hibernation').getByRole('checkbox').check();
  await expect(page.getByRole('button', { name: 'Add 1 word' }).first()).toBeEnabled();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '152-add-many-done');

  const words = (await (await request.get(`/api/lists/${manga}/words`)).json()) as { kanji: string | null; kana: string; lists: number[] }[];
  expect(words.map((w) => w.kanji ?? w.kana).sort()).toEqual(['刷る', '犬', '猫', '食べる'].sort());
  // 犬 is one word in both lists, not a copy.
  expect(words.find((w) => w.kana === 'いぬ')!.lists).toHaveLength(2);

  // Add more starts again with an empty box.
  await page.getByRole('button', { name: 'Add more words' }).click();
  await expect(page.getByLabel('One word per line')).toHaveValue('');
});

test('into a kanji lesson: words with its kanji are linked, the ones you have too', async ({ page, request }, testInfo) => {
  expect((await request.post('/api/import', { data: { text: '夜/よる - night', list: 'School' } })).ok()).toBeTruthy();
  const courses = (await (await request.get('/api/kanji-courses')).json()) as { name: string; lessons: { id: number; label: string }[] }[];
  const lesson = courses.find((c) => c.name === 'Sakura N4')!.lessons.find((l) => l.label === '10')!;

  await page.goto(`/#/kanji-lessons/${lesson.id}`);
  await page.getByRole('link', { name: 'Add many words' }).click();
  await expect(page.getByTestId('add-many-lesson')).toContainText('Into Sakura N4 L10');
  await page.getByLabel('One word per line').fill('夜\n夜明け\n猫');
  await page.getByRole('button', { name: 'Look them up' }).click();
  await page.getByLabel('To list').selectOption({ label: 'School' });
  const rows = page.getByTestId('add-many-row');
  // A word already in the list is still linked to the lesson.
  await expect(rows.first().getByTestId('add-many-note')).toHaveText('Already in School; linked to the lesson if ticked.');
  await expect(rows.first().getByRole('checkbox')).toBeChecked();
  await page.getByRole('button', { name: 'Add 3 words' }).click();
  await expect(page.getByTestId('add-many-result')).toHaveText('Added 2 words to School, 1 word was in it already.');
  await expect(page.getByTestId('add-many-lesson-result')).toContainText('Linked 2 to L10; left out 猫');
  // Done words are unticked, so a second tap has nothing to go over again.
  await expect(page.getByRole('button', { name: 'Add 0 words' })).toBeDisabled();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '153-add-many-lesson');
  await page.getByRole('link', { name: 'Back to the lesson' }).click();
  await expect(page.getByTestId('lesson-words').getByRole('listitem')).toHaveCount(2);
});

test('a word you have in another spelling joins the list instead of a second copy', async ({ page, request }) => {
  expect((await request.post('/api/import', { data: { text: '為る/する - to do', list: 'School' } })).ok()).toBeTruthy();
  expect((await request.post('/api/dict/look-up')).ok()).toBeTruthy();
  const manga = await listId(request, 'Manga');
  await page.goto(`/#/dict/many?list=${manga}`);
  await page.getByLabel('One word per line').fill('する');
  await page.getByRole('button', { name: 'Look them up' }).click();
  const row = page.getByTestId('add-many-row');
  await expect(row.getByTestId('add-many-note')).toHaveText('You have it as 為る in School; it joins Manga with its progress.');
  await page.getByRole('button', { name: 'Add 1 word' }).click();
  await expect(page.getByTestId('add-many-result')).toHaveText('Put 1 word you had in other lists in it too.');
  const words = (await (await request.get(`/api/lists/${manga}/words`)).json()) as { kanji: string | null; kana: string; lists: number[] }[];
  expect(words).toHaveLength(1);
  expect(words[0]).toMatchObject({ kanji: '為る', kana: 'する' });
  expect(words[0].lists).toHaveLength(2);
});
