import { expect, test, type APIRequestContext } from '@playwright/test';
import { expectNoHorizontalScroll, listId, resetDb, shot } from './helpers';

// Kanji courses (#/kanji-courses): Sakura N4 comes with its 20 lessons; new
// courses and lessons are made in the app, kanji attached from the
// dictionary, and words linked one by one or a list at once. The end-to-end
// dictionary has only a few kanji (日 本 学 明 物 校 構 食 夜).

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

/** A kanji vocab list with 明るい and 夜, as the class's would be. */
async function kanjiVocab(request: APIRequestContext) {
  expect((await request.post('/api/lists', { data: { name: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  const text = '明るい/あかるい - bright\n夜/よる - night\nねこ - cat';
  expect((await request.post('/api/import', { data: { text, list: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  return listId(request, 'Sakura Kanji Vocab');
}

test('a new course and lesson, with kanji attached by typing them or by a reading', async ({ page, request }, testInfo) => {
  await kanjiVocab(request);
  await page.goto('/#/kanji-test');
  await page.getByRole('link', { name: 'Kanji courses' }).click();
  await expect(page).toHaveURL(/#\/kanji-courses$/);
  await expect(page.getByTestId('kanji-course')).toHaveCount(1);
  await expect(page.getByTestId('kanji-course')).toContainText('20 lessons · 200 kanji');

  await page.getByLabel('Course name').fill('N3 Somatome');
  await page.getByLabel('Word list of the new course').selectOption({ label: 'Sakura Kanji Vocab' });
  await page.getByRole('button', { name: 'Add course' }).click();
  await expect(page.getByTestId('kanji-course')).toHaveCount(2);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '130-kanji-courses');

  await page.getByTestId('kanji-course').filter({ hasText: 'N3 Somatome' }).click();
  await expect(page.getByRole('heading', { name: 'N3 Somatome' })).toBeVisible();
  await page.getByLabel('Number').fill('1-1');
  await page.getByLabel('Group (optional)').fill('Week 1');
  await page.getByLabel('Title (optional)').fill('Day 1');
  await page.getByRole('button', { name: 'Add lesson' }).click();
  await expect(page.getByTestId('course-lesson')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Week 1' })).toBeVisible();
  // The next lesson's group is filled in from the last one.
  await expect(page.getByLabel('Group (optional)')).toHaveValue('Week 1');

  await page.getByTestId('course-lesson').click();
  await expect(page.getByRole('heading', { name: '1-1 Day 1' })).toBeVisible();
  // Kanji typed or pasted are added each once, other characters left out.
  await page.getByLabel('Kanji or a reading').fill('日本の学校');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('heading', { name: '4 kanji' })).toBeVisible();
  await expect(page.getByTestId('lesson-batch')).toHaveCount(1);
  // A reading shows the kanji read so, to tap.
  await page.getByLabel('Kanji or a reading').fill('yoru');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Add 夜' }).click();
  await expect(page.getByRole('heading', { name: '5 kanji' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add 夜' })).toHaveText('Added');
  await page.getByLabel('Kanji or a reading').fill('明物構');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  // Eight kanji: batches of 3, 3 and 2.
  const batches = page.getByTestId('lesson-batch');
  await expect(batches).toHaveCount(3);
  await expect(batches.nth(0)).toContainText('日');
  await expect(batches.nth(2).getByRole('link')).toHaveText(['物', '構']);
  // Moved and taken out.
  await page.getByRole('button', { name: 'Move 構 earlier' }).click();
  await expect(batches.nth(2).getByRole('link')).toHaveText(['構', '物']);
  await page.getByRole('button', { name: 'Take 物 out' }).click();
  await expect(page.getByRole('heading', { name: '7 kanji' })).toBeVisible();
  await expect(batches).toHaveCount(2);
  await expect(batches.nth(1).getByRole('link')).toHaveText(['校', '夜', '明', '構']);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '131-kanji-lesson');

  // 明 is in Sakura N4 L2 too: a kanji is once per course, not once overall. The kanji page shows both.
  await batches.nth(1).getByRole('link', { name: '明' }).click();
  await expect(page.getByTestId('kanji-lessons-of').getByRole('listitem')).toHaveText(['Sakura N4 · L2 形容詞 Adjectives 1', 'N3 Somatome · 1-1 Day 1']);
});

test("a word's Kanji lesson, a list linked at once, and a Renshuu list imported into a lesson", async ({ page, request }, testInfo) => {
  const vocab = await kanjiVocab(request);
  const words = (await (await request.get(`/api/lists/${vocab}/words`)).json()) as { id: number; kana: string }[];
  const bright = words.find((w) => w.kana === 'あかるい')!;

  // One word: its editor offers the lessons whose kanji it's written with.
  await page.goto(`/#/lists/${vocab}?word=${bright.id}`);
  const lesson = page.getByLabel('Kanji lesson in Sakura N4');
  await expect(lesson).toHaveValue('');
  await lesson.selectOption({ label: 'L2 形容詞 Adjectives 1' });
  await expect(page.getByTestId('word-kanji-lessons').getByRole('link')).toHaveText('L2 形容詞 Adjectives 1');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '132-word-kanji-lesson');

  // The rest of the list at once: 夜 goes to L10; 明るい is linked already, ねこ has no kanji.
  await page.goto('/#/kanji-courses');
  await page.getByTestId('kanji-course').click();
  await page.getByLabel('Word list of the course').selectOption({ label: 'Sakura Kanji Vocab' });
  await page.getByRole('link', { name: 'Link words to lessons' }).click();
  await expect(page.getByLabel('Words from list')).toHaveValue(String(vocab));
  const proposals = page.getByTestId('link-proposals').getByRole('listitem');
  await expect(proposals).toHaveCount(1);
  await expect(proposals).toContainText('夜');
  await expect(proposals).toContainText('L10');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '133-link-words');
  await page.getByRole('button', { name: 'Link 1 word' }).click();
  await expect(page.getByText('Linked 1 word.')).toBeVisible();
  await expect(page.getByTestId('link-none')).toBeVisible();

  // A Renshuu list made for L2: its words are added to the course's list and linked; 猫 isn't a course kanji.
  await page.goto('/#/kanji-courses');
  await page.getByTestId('kanji-course').click();
  await page.getByTestId('course-lesson').filter({ hasText: 'L2 形容詞' }).click();
  await expect(page.getByTestId('lesson-words').getByRole('listitem')).toHaveCount(1);
  await page.getByRole('link', { name: 'Import a Renshuu list into it' }).click();
  await expect(page.getByTestId('import-lesson')).toContainText('Into Sakura N4 L2');
  await expect(page.getByLabel('Which list is it?')).toHaveValue(String(vocab));
  await page.getByLabel('…or paste it').fill('明日/あした - tomorrow\n明るい/あかるい - bright\n猫/ねこ - cat');
  await page.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByTestId('import-lesson-result')).toContainText('Linked 1 to L2; left out 猫');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '134-import-into-lesson');
  await page.getByRole('link', { name: 'Back to the lesson' }).click();
  const linked = page.getByTestId('lesson-words').getByRole('listitem');
  await expect(linked).toHaveCount(2);

  // Taken out of the lesson, the word stays in its list.
  await page.getByRole('button', { name: 'Take 明日 out of the lesson' }).click();
  await expect(linked).toHaveCount(1);
  const after = (await (await request.get(`/api/lists/${vocab}/words`)).json()) as { kana: string }[];
  expect(after.map((w) => w.kana)).toContain('あした');
});
