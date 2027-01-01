import { expect, test, type APIRequestContext } from '@playwright/test';
import { expectNoHorizontalScroll, listId, openStudy, resetDb, shot, tab } from './helpers';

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
  // Courses are the Kanji screen (under Study), each with the next batch to learn.
  await page.goto('/#/');
  await openStudy(page, 'Kanji');
  await expect(page).toHaveURL(/#\/kanji-courses$/);
  await expect(page.getByRole('heading', { name: 'Kanji', exact: true })).toBeVisible();
  await expect(page.getByTestId('kanji-course')).toHaveCount(1);
  await expect(page.getByTestId('kanji-course')).toContainText('0 of 200 kanji introduced');
  await expect(page.getByTestId('kanji-course')).toContainText('Batch 1 of 3 next');
  await expect(page.getByTestId('learn-batch')).toHaveAttribute('href', /#\/kanji-lessons\/\d+\/batches\/1$/);
  await expect(page.getByTestId('kanji-course').getByRole('link', { name: /All 20 lessons/ })).toBeVisible();
  await expect(tab(page, 'Study')).toHaveAttribute('aria-current', 'page');

  await page.getByText('New course').click();

  await page.getByLabel('Course name').fill('N3 Somatome');
  await page.getByLabel('Word list of the new course').selectOption({ label: 'Sakura Kanji Vocab' });
  await page.getByRole('button', { name: 'Add course' }).click();
  await expect(page.getByTestId('kanji-course')).toHaveCount(2);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '130-kanji-courses');

  await page.getByTestId('kanji-course').filter({ hasText: 'N3 Somatome' }).getByRole('link', { name: /All 0 lessons/ }).click();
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
  // With kanji in the lesson, changing them waits behind Edit kanji.
  await expect(page.getByLabel('Kanji or a reading')).toBeHidden();
  await page.getByRole('button', { name: 'Edit kanji' }).click();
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
  await expect(batches.nth(2).locator('.lesson-kanji__char')).toHaveText(['物', '構']);
  // Moved and taken out.
  await page.getByRole('button', { name: 'Move 構 earlier' }).click();
  await expect(batches.nth(2).locator('.lesson-kanji__char')).toHaveText(['構', '物']);
  await page.getByRole('button', { name: 'Take 物 out' }).click();
  await expect(page.getByRole('heading', { name: '7 kanji' })).toBeVisible();
  await expect(batches).toHaveCount(2);
  await expect(batches.nth(1).locator('.lesson-kanji__char')).toHaveText(['校', '夜', '明', '構']);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '131-kanji-lesson');

  // 明 is in Sakura N4 L2 too: a kanji is once per course, not once overall. The kanji page shows both.
  await batches.nth(1).getByRole('link', { name: '明' }).click();
  await expect(page.getByTestId('kanji-lessons-of').getByRole('listitem')).toHaveText(['Sakura N4 · L2 形容詞 Adjectives 1', 'N3 Somatome · 1-1 Day 1']);
});

test("a word's kanji lessons, a list linked at once, and a Renshuu list imported into a lesson", async ({ page, request }, testInfo) => {
  const vocab = await kanjiVocab(request);
  const words = (await (await request.get(`/api/lists/${vocab}/words`)).json()) as { id: number; kana: string }[];
  const bright = words.find((w) => w.kana === 'あかるい')!;

  // One word: its editor offers the lessons whose kanji it's written with.
  await page.goto(`/#/lists/${vocab}?word=${bright.id}`);
  const lesson = page.getByRole('checkbox', { name: 'L2 形容詞 Adjectives 1' });
  await expect(lesson).not.toBeChecked();
  await lesson.check();
  await expect(page.getByRole('link', { name: 'Open L2 形容詞 Adjectives 1' })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '132-word-kanji-lesson');

  // The rest of the list at once: 夜 goes to L10; 明るい is linked already, ねこ has no kanji.
  await page.goto('/#/kanji-courses');
  await page.getByTestId('kanji-course').getByRole('link', { name: /All \d+ lessons/ }).click();
  // Saved before going on: the link screen reads the course's list.
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && /\/api\/kanji-courses\/\d+$/.test(r.url()));
  await page.getByLabel('Word list of the course').selectOption({ label: 'Sakura Kanji Vocab' });
  await saved;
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
  // A slip is undone at once, and linked again.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('Took 1 word out of their lessons again.')).toBeVisible();
  await expect(proposals).toHaveCount(1);
  await page.getByRole('button', { name: 'Link 1 word' }).click();
  await expect(page.getByTestId('link-none')).toBeVisible();

  // A Renshuu list made for L2: its words are added to the course's list and linked; 猫 isn't a course kanji.
  await page.goto('/#/kanji-courses');
  await page.getByTestId('kanji-course').getByRole('link', { name: /All \d+ lessons/ }).click();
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

test('after a link the rest start unchecked, so a second tap links nothing', async ({ page, request }, testInfo) => {
  expect((await request.post('/api/lists', { data: { name: 'Two' } })).ok()).toBeTruthy();
  const text = '夜/よる - night\n明日/あした - tomorrow';
  expect((await request.post('/api/import', { data: { text, list: 'Two' } })).ok()).toBeTruthy();
  const two = await listId(request, 'Two');
  await page.goto('/#/kanji-courses');
  await page.getByTestId('kanji-course').getByRole('link', { name: /All \d+ lessons/ }).click();
  await expect(page).toHaveURL(/kanji-courses\/\d+/);
  const course = page.url().match(/kanji-courses\/(\d+)/)![1];
  await page.goto(`/#/kanji-courses/${course}/link?list=${two}`);
  const proposals = page.getByTestId('link-proposals').getByRole('listitem');
  await expect(proposals).toHaveCount(2);
  await proposals.filter({ hasText: '明日' }).getByRole('checkbox').uncheck();
  await page.getByRole('button', { name: 'Link 1 word' }).click();
  await expect(page.getByText('Linked 1 word.')).toBeVisible();
  await expect(proposals).toHaveCount(1);
  await expect(proposals.getByRole('checkbox')).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Link 0 words' })).toBeDisabled();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '138-link-rest-unchecked');
  // Undo takes 夜 back out: both are proposed again, checked.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(proposals).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Link 2 words' })).toBeEnabled();
});

test('a batch: each kanji introduced, then a check; done, the batch is introduced', async ({ page, request }, testInfo) => {
  await kanjiVocab(request);
  await page.goto('/#/kanji-courses');
  await page.getByTestId('kanji-course').getByRole('link', { name: /All \d+ lessons/ }).click();
  await page.getByLabel('Word list of the course').selectOption({ label: 'Sakura Kanji Vocab' });
  await page.getByTestId('course-lesson').filter({ hasText: 'L10 時' }).click();
  await expect(page.getByTestId('lesson-introduced')).toHaveText('0 of 10 kanji introduced');
  const batches = page.getByTestId('lesson-batch');
  await expect(batches).toHaveCount(3);
  await batches.nth(0).getByRole('link', { name: 'Learn' }).click();
  await expect(page).toHaveURL(/#\/kanji-lessons\/\d+\/batches\/1$/);

  // 朝 and 昼 have no entry in the end-to-end dictionary; 夜 has, with the list's word 夜.
  await expect(page.getByTestId('batch-place')).toHaveText('Batch 1 of 3 · kanji 1 of 3');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('朝');
  await page.getByRole('button', { name: 'Next kanji' }).click();
  // Each kanji starts at the top, not where the last one's button was.
  await page.getByRole('button', { name: 'Next kanji' }).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Next kanji' }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('夜');
  // Back too.
  await page.getByRole('button', { name: 'Back' }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByRole('button', { name: 'Next kanji' }).click();
  await expect(page.getByTestId('intro-words')).toContainText('night');
  await expect(page.getByRole('img', { name: /Square 1 of 1, tracing 夜/ })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '135-batch-intro');

  // The check: 夜 the word read, written and among look-alikes; 朝 and 昼 by their meaning.
  await page.getByRole('button', { name: 'Check the batch' }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Check the batch' }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  const question = page.getByTestId('kanji-question');
  for (let i = 0; i < 6; i++) {
    await expect(question).toBeVisible();
    const kind = await question.getAttribute('data-kind');
    if (kind === 'reading') {
      await page.getByLabel('Answer in kana').fill('よる');
      await page.getByRole('button', { name: 'Check' }).click();
      await page.getByRole('button', { name: 'Next' }).click();
    } else if (kind === 'lookalike') {
      await question.getByRole('button', { name: '夜', exact: true }).click();
      await page.getByRole('button', { name: 'Next' }).click();
    } else {
      if (await page.getByRole('button', { name: 'Show answer' }).isVisible()) await page.getByRole('button', { name: 'Show answer' }).click();
      await page.getByRole('button', { name: 'Knew it' }).click();
    }
    if (await page.getByTestId('batch-done').isVisible()) break;
  }
  await expect(page.getByTestId('batch-done')).toHaveText('朝 昼 夜 are introduced.');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '136-batch-done');
  await page.getByRole('button', { name: 'Back to L10' }).click();
  await expect(page.getByTestId('lesson-introduced')).toHaveText('3 of 10 kanji introduced');
  await expect(batches.nth(0)).toContainText('Introduced');
  await expect(batches.nth(0).getByRole('link', { name: 'Go through again' })).toBeVisible();
  await shot(page, testInfo, '137-lesson-progress');

  // A check ended early doesn't introduce its batch.
  await batches.nth(1).getByRole('link', { name: 'Learn' }).click();
  await page.getByRole('button', { name: 'Next kanji' }).click();
  await page.getByRole('button', { name: 'Next kanji' }).click();
  await page.getByRole('button', { name: 'Check the batch' }).click();
  await page.getByRole('button', { name: 'End' }).click();
  await expect(page.getByTestId('batch-done')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to L10' }).click();
  await expect(page.getByTestId('lesson-introduced')).toHaveText('3 of 10 kanji introduced');

  // A refresher: the rest of the lesson marked known at once, and cleared again after a confirm.
  await page.getByRole('button', { name: 'I know these' }).click();
  await expect(page.getByTestId('lesson-introduced')).toHaveText('10 of 10 kanji introduced');
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Introduce them again' }).click();
  await expect(page.getByTestId('lesson-introduced')).toHaveText('0 of 10 kanji introduced');
});
