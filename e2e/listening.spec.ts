import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalScroll, resetDb, shot, tab } from './helpers';

// JLPT-style listening (Mikita, 22 Dec 2026): practice tests from YouTube, a
// question at a time, heard once; a few a day on Today, with a streak.
// YouTube itself isn't reachable from the tests: a stand-in for its player
// API plays a stretch in a moment and records what was asked of it.

test.beforeEach(async ({ request, page }) => {
  await resetDb(request);
  await page.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({ contentType: 'text/javascript', body: FAKE_PLAYER }));
});

// window.ytLikeIphone: seeks before the first play are ignored and the video starts from its cued start (or 0:00), as on an iPhone.
const FAKE_PLAYER = `
window.ytCalls = [];
window.YT = {
  Player: class {
    constructor(el, opts) {
      this.opts = opts;
      this.t = window.ytLikeIphone ? (window.ytIgnoreCue ? 0 : opts.playerVars.start || 0) : 0;
      this.played = false;
      window.ytPlayer = this;
      const box = document.createElement('div');
      box.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;color:#bbb;font:14px sans-serif';
      box.textContent = 'YouTube video ' + opts.videoId;
      box.addEventListener('click', () => this.playVideo());
      el.replaceWith(box);
      setTimeout(() => opts.events.onReady && opts.events.onReady(), 10);
    }
    seekTo(s) {
      window.ytCalls.push('seek ' + s);
      if (window.ytLikeIphone && !this.played) return;
      this.t = s;
    }
    setPlaybackRate(r) { window.ytCalls.push('rate ' + r); }
    playVideo() {
      window.ytCalls.push('play');
      this.played = true;
      clearInterval(this.timer);
      this.timer = setInterval(() => { this.t += 1; }, 30);
      this.opts.events.onStateChange && this.opts.events.onStateChange({ data: 1 });
    }
    pauseVideo() { clearInterval(this.timer); window.ytCalls.push('pause ' + Math.round(this.t)); }
    getCurrentTime() { return this.t; }
    destroy() { clearInterval(this.timer); }
  },
};
window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady();
`;

/** A test of four questions: three with their answers, one (part 3) without. */
const TEST_FILE = {
  level: 'N5',
  title: 'N5 practice test 1',
  videoId: 'https://www.youtube.com/watch?v=TaXw3mCphMo',
  questions: [
    {
      part: 1,
      number: 1,
      start: 107,
      end: 148,
      options: 4,
      answer: 3,
      transcript: 'レストランで女の人と店の人が話しています。\n店の人は何をいくつ持ってきますか?',
      notes: {
        key: { text: 'いえ、ジュースは1つです。', start: 134, end: 136.5, why: 'He says two juices; she corrects it to one.' },
        traps: [{ kind: 'changed', text: 'スパゲッティとりんごジュースを2つですね。' }],
      },
    },
    { part: 1, number: 2, start: 161, end: 206, options: 4, answer: 1, transcript: 'じゃあ緑をください。' },
    { part: 3, number: 1, start: 1124, end: 1150, options: 3, answer: null, transcript: '友達に何と言いますか?\n1. 今何時?\n2. 今時間がある。\n3. 今10時だよ。' },
    { part: 4, number: 1, start: 1354, end: 1374, options: 3, answer: 2, transcript: '山田さんは毎日学校まで何で来ますか?' },
  ],
};

const calls = (page: Page) => page.evaluate(() => (window as unknown as { ytCalls: string[] }).ytCalls);

/** Plays the question once and waits for the answers. */
async function listen(page: Page) {
  await expect(page.getByTestId('listening-pick-1')).toHaveCount(0);
  await page.getByTestId('listening-play').click();
  await expect(page.getByTestId('listening-pick-1')).toBeVisible();
}

test('Listening: add a test, hear three questions once each, and keep a streak', async ({ page }, testInfo) => {
  await page.goto('/#/listening');
  await expect(tab(page, 'Listening')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('listening-empty')).toBeVisible();
  // Nothing on Today until a test is added.
  await page.goto('/');
  await expect(page.getByTestId('daily-review')).toBeVisible();
  await expect(page.getByTestId('listening-card')).toHaveCount(0);

  // A broken file says what's wrong; a good one adds the test.
  await tab(page, 'Listening').click();
  const file = page.getByTestId('listening-file');
  await file.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...TEST_FILE, level: 'N9' })) });
  await expect(page.getByTestId('listening-problems')).toContainText('level must be one of N5, N4, N3, N2, N1');
  await file.setInputFiles({ name: 'n5-1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(TEST_FILE)) });
  await expect(page.getByTestId('listening-added')).toHaveText('1 test added.');
  await expect(page.getByTestId('listening-test')).toContainText('N5 practice test 1');
  await expect(page.getByTestId('listening-test')).toContainText('0 of 4 questions answered');
  await expect(page.getByTestId('listening-start')).toHaveText('Listen: 3 questions');
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '190-listening-tab');

  // Today has the day's questions behind one button.
  await tab(page, 'Today').click();
  await expect(page.getByTestId('listening-card').getByTestId('listening-start')).toHaveText('Listen: 3 questions');
  await expect(page.getByTestId('listening-streak')).toHaveText('Do 3 a day to start a streak');
  await shot(page, testInfo, '191-today-listening');
  await page.getByTestId('listening-start').click();

  // 1: heard once (no answers before it ends), then a wrong pick.
  await expect(page.getByTestId('listening-position')).toHaveText('1 of 3');
  await expect(page.getByTestId('listening-question')).toContainText('Task');
  await expect(page.getByTestId('video-frame')).toContainText('YouTube video TaXw3mCphMo');
  await shot(page, testInfo, '192-listening-question');
  await listen(page);
  // It played from the question's start and stopped at its end.
  expect(await calls(page)).toEqual(expect.arrayContaining(['rate 1', 'seek 107', 'play']));
  expect((await calls(page)).find((c) => c.startsWith('pause'))).toMatch(/^pause 1(4[89]|5\d)$/);
  await expect(page.getByTestId('listening-play')).toHaveCount(0);
  await shot(page, testInfo, '193-listening-pick');
  await page.getByTestId('listening-pick-1').click();
  await expect(page.getByTestId('listening-result')).toHaveText('You picked 1. The answer is 3.');
  await expect(page.getByTestId('listening-transcript')).toContainText('店の人は何をいくつ持ってきますか?');
  // What decides it, heard again on its own; why the others are traps.
  await expect(page.getByTestId('listening-key')).toHaveText('いえ、ジュースは1つです。');
  await expect(page.getByTestId('listening-traps')).toContainText('Changed later: スパゲッティとりんごジュースを2つですね。');
  await page.getByTestId('listening-hear-key').click();
  await expect.poll(async () => (await calls(page)).includes('seek 134')).toBe(true);
  await expect(page.getByTestId('listening-hear-key')).toBeEnabled();
  // It stopped too early: two seconds later from now on.
  await page.getByTestId('listening-end-later').click();
  await expect(page.getByTestId('listening-end-now')).toHaveText('Now ends at 2:30.');
  // The answer in the video: from the question's end to the next one's bell (1-2 starts at 161, its bell at 158).
  await page.evaluate(() => (window as unknown as { ytCalls: string[] }).ytCalls.splice(0));
  await page.getByTestId('listening-answer-video').click();
  await expect.poll(async () => (await calls(page)).find((c) => c.startsWith('pause'))).toMatch(/^pause 1(5[89]|6\d)$/);
  // Again, slower, and stopped halfway.
  await page.getByTestId('listening-slower').click();
  await expect.poll(async () => (await calls(page)).includes('rate 0.75')).toBe(true);
  await page.getByTestId('listening-stop').click();
  await expect(page.getByTestId('listening-slower')).toBeEnabled();
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '194-listening-result');
  await page.getByTestId('listening-next').click();

  // 2: right.
  await expect(page.getByTestId('listening-position')).toHaveText('2 of 3');
  await listen(page);
  await page.keyboard.press('1');
  await expect(page.getByTestId('listening-result')).toHaveText('Right: 1.');
  await page.getByTestId('listening-next').click();

  // 3: the file doesn't know the answer, so you tell it from the video, once.
  await expect(page.getByTestId('listening-question')).toContainText('What do you say');
  await listen(page);
  await expect(page.getByTestId('listening-pick-4')).toHaveCount(0);
  await page.getByTestId('listening-pick-2').click();
  await expect(page.getByTestId('listening-ask-answer')).toHaveText('You picked 2. Which answer does the video show?');
  await expect(page.getByTestId('listening-next')).toHaveCount(0);
  // The video shows it after the question, and stops by itself before the next one (20 s at most).
  await page.evaluate(() => (window as unknown as { ytCalls: string[] }).ytCalls.splice(0));
  await page.getByTestId('listening-show-answer').click();
  await expect.poll(async () => (await calls(page)).find((c) => c.startsWith('pause'))).toMatch(/^pause 11[7-8]\d$/);
  expect(await calls(page)).toContain('seek 1150');
  await shot(page, testInfo, '195-listening-tell-answer');
  await page.getByTestId('listening-tell-2').click();
  await expect(page.getByTestId('listening-result')).toHaveText('Right: 2.');
  await page.getByTestId('listening-next').click();

  // Done for today: two right of three, and a one-day streak; one more question is left.
  await expect(page.getByTestId('listening-done')).toHaveText('Done: 2 of 3 questions right.');
  await expect(page.getByTestId('listening-streak')).toHaveText('1 day in a row');
  await shot(page, testInfo, '196-listening-done');
  await expect(page.getByTestId('listening-more')).toHaveText('3 more');

  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(page.getByTestId('listening-today-done')).toHaveText('Done for today.');
  await expect(page.getByTestId('listening-streak')).toHaveText('1 day in a row');
  await tab(page, 'Listening').click();
  await expect(page.getByTestId('listening-test')).toContainText('3 of 4 questions answered, 2 right');

  // "3 more" gives the one left, and once it's answered there are no more.
  await page.getByTestId('listening-more').click();
  await expect(page.getByTestId('listening-position')).toHaveText('1 of 1');
  await expect(page.getByTestId('listening-question')).toContainText('Quick reply');
  await listen(page);
  await page.getByTestId('listening-pick-2').click();
  await page.getByTestId('listening-next').click();
  await expect(page.getByTestId('listening-done')).toHaveText('Done: 1 of 1 question right.');
  await expect(page.getByTestId('listening-more')).toHaveCount(0);
});

test('Listening: the day’s questions come from the hardest level, or the one you choose', async ({ page, request }) => {
  const n4 = { ...TEST_FILE, level: 'N4', title: 'N4 practice test 1', videoId: 'ylaULLo6r0w', questions: [TEST_FILE.questions[3]] };
  expect((await request.post('/api/listening/tests', { data: { tests: [TEST_FILE, n4] } })).ok()).toBeTruthy();
  await page.goto('/#/listening');
  const level = page.getByTestId('listening-level');
  await expect(level.getByRole('button', { name: 'Auto (N4)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(level.getByRole('button', { name: 'N4', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('listening-card')).toContainText('1');
  await level.getByRole('button', { name: 'N5', exact: true }).click();
  await expect(level.getByRole('button', { name: 'N5', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('listening-start').click();
  await expect(page.getByTestId('listening-position')).toHaveText('1 of 3');
  await expect(page.getByTestId('listening-question')).toContainText('N5');
});

test('Listening on an iPhone: a seek ignored before the first play, or a tap on the video, still plays just the question', async ({ page, request }) => {
  expect((await request.post('/api/listening/tests', { data: { tests: [TEST_FILE] } })).ok()).toBeTruthy();
  // The video starts from 0:00 whatever was asked: it's put back at the question and stops at its end.
  await page.addInitScript(() => Object.assign(window, { ytLikeIphone: true, ytIgnoreCue: true }));
  await page.goto('/#/listening/go');
  await listen(page);
  const pauses = (await calls(page)).filter((c) => c.startsWith('pause'));
  expect(pauses).toHaveLength(1);
  expect(pauses[0]).toMatch(/^pause 1(4[89]|5\d)$/);
  expect((await calls(page)).filter((c) => c === 'seek 107').length).toBeGreaterThan(1);
  await page.getByTestId('listening-pick-3').click();
  await page.getByTestId('listening-next').click();

  // 2: a tap on the video itself, before Listen, plays the question too.
  await expect(page.getByTestId('listening-position')).toHaveText('2 of 3');
  await page.evaluate(() => (window as unknown as { ytCalls: string[] }).ytCalls.splice(0));
  await page.getByTestId('video-frame').click();
  await expect(page.getByTestId('listening-pick-1')).toBeVisible();
  expect((await calls(page)).filter((c) => c.startsWith('pause'))[0]).toMatch(/^pause 2(0[6-9]|1\d)$/);

  // It stopped too early: the rest plays at once, before you pick.
  await page.evaluate(() => (window as unknown as { ytCalls: string[] }).ytCalls.splice(0));
  await page.getByTestId('listening-end-later').click();
  await expect(page.getByTestId('listening-end-now')).toHaveText('Now ends at 3:28.');
  await expect.poll(async () => (await calls(page)).some((c) => c.startsWith('pause'))).toBe(true);
  expect(await calls(page)).toEqual(expect.arrayContaining(['seek 206', 'play']));

  // Once answered, a tap on the video plays on (to the answer it shows), not the question again.
  await page.getByTestId('listening-pick-1').click();
  await expect(page.getByTestId('listening-result')).toBeVisible();
  await page.evaluate(() => (window as unknown as { ytCalls: string[] }).ytCalls.splice(0));
  await page.getByTestId('video-frame').click();
  await page.waitForTimeout(500);
  expect(await calls(page)).toEqual(['play']);
});

test('Listening: an answer the file got wrong is put right from the video', async ({ page, request }) => {
  expect((await request.post('/api/listening/tests', { data: { tests: [TEST_FILE] } })).ok()).toBeTruthy();
  await page.goto('/#/listening/go');
  await listen(page);
  await page.getByTestId('listening-pick-1').click();
  await expect(page.getByTestId('listening-result')).toHaveText('You picked 1. The answer is 3.');
  await page.getByTestId('listening-fix-answer').click();
  await expect(page.getByTestId('listening-fix-3')).toHaveCount(0);
  await page.getByTestId('listening-fix-1').click();
  await expect(page.getByTestId('listening-result')).toHaveText('Right: 1.');
});

test('Listening: what catches you, by part and by trap, and a round of the trap that catches you most', async ({ page, request }, testInfo) => {
  const changed = { key: { text: 'じゃあ緑をください。', why: 'She picks green.' }, traps: [{ kind: 'changed', text: '箱の色は4つ。' }] };
  const file = { ...TEST_FILE, questions: [TEST_FILE.questions[0], { ...TEST_FILE.questions[1], notes: changed }, TEST_FILE.questions[3]] };
  expect((await request.post('/api/listening/tests', { data: { tests: [file] } })).ok()).toBeTruthy();
  await page.goto('/#/listening');
  await expect(page.getByTestId('listening-stats')).toHaveCount(0);

  // A wrong answer to the first question: its trap is "Changed later".
  await page.goto('/#/listening/go');
  await listen(page);
  await page.getByTestId('listening-pick-1').click();
  await expect(page.getByTestId('listening-result')).toHaveText('You picked 1. The answer is 3.');

  await page.goto('/#/listening');
  const stats = page.getByTestId('listening-stats');
  await expect(stats).toContainText('From your first answers (1). The numbers say more after about 30.');
  await expect(page.getByTestId('listening-stats-parts').locator('li')).toHaveText(['問題1 Task0% 0 of 1']);
  await expect(page.getByTestId('listening-stats-traps').locator('li')).toHaveText(['Changed later1 time']);
  await shot(page, testInfo, '197-listening-stats');

  // The round: the other question with that trap, under the trap's name.
  await page.getByTestId('listening-practise-trap').click();
  await expect(page).toHaveURL(/#\/listening\/go\?trap=changed$/);
  await expect(page.getByRole('heading', { name: 'Listening: Changed later' })).toBeVisible();
  await expect(page.getByTestId('listening-position')).toHaveText('1 of 1');
  await expect(page.getByText(/問題1 \(Task\) · 2$/)).toBeVisible();
});

test('Listening: a question’s words open in the dictionary, to add to the Listening list', async ({ page, request }, testInfo) => {
  const words = [{ word: '食べる', reading: 'たべる' }, { word: 'ちょうど', reading: 'ちょうど' }];
  expect((await request.post('/api/listening/tests', { data: { tests: [{ ...TEST_FILE, questions: [{ ...TEST_FILE.questions[0], words }] }] } })).ok()).toBeTruthy();
  await page.goto('/#/listening/go');
  await listen(page);
  await page.getByTestId('listening-pick-3').click();
  const list = page.getByTestId('listening-words');
  await expect(list).toContainText("Tap one you'd like to learn to add it to Listening.");
  await expect(list.getByTestId('listening-word')).toHaveText(['食べるたべる', 'ちょうど']);
  await shot(page, testInfo, '198-listening-words');

  // In the sheet over the question: the search, the entry, and Listening as the list.
  await list.getByRole('link', { name: /食べる/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Dictionary' });
  await expect(page).toHaveURL(/#\/listening\/go$/);
  await sheet.getByTestId('dict-row').first().getByRole('link').first().click();
  await sheet.getByRole('button', { name: 'Add to list' }).click();
  await expect(sheet.getByLabel('To list').locator('option:checked')).toHaveText('Listening');
  await sheet.getByRole('button', { name: 'Add to Listening' }).click();
  await expect(sheet.getByText('Added 食べる to Listening. It waits for a page.')).toBeVisible();
  await sheet.getByRole('button', { name: 'Close the dictionary' }).click();

  // Back on the question, as it was: the word is yours now.
  await expect(page.getByTestId('listening-result')).toHaveText('Right: 3.');
  await expect(list.getByTestId('listening-word').first()).toHaveClass('is-mine');
  await expect(list.getByTestId('listening-word').first()).toContainText('in Listening');
});

test('Listening: left before telling the answer, the question comes back to tell it', async ({ page, request }) => {
  const one = { ...TEST_FILE, questions: [TEST_FILE.questions[2], TEST_FILE.questions[3]] };
  expect((await request.post('/api/listening/tests', { data: { tests: [one] } })).ok()).toBeTruthy();
  await page.goto('/#/listening/go');
  await listen(page);
  await page.getByTestId('listening-pick-3').click();
  await expect(page.getByTestId('listening-ask-answer')).toBeVisible();
  await tab(page, 'Today').click();
  await page.getByTestId('listening-start').click();
  // Straight to telling it: your pick was kept.
  await expect(page.getByTestId('listening-ask-answer')).toHaveText('You picked 3. Which answer does the video show?');
  await expect(page.getByTestId('listening-transcript')).toContainText('今10時だよ');
  await page.getByTestId('listening-tell-1').click();
  await expect(page.getByTestId('listening-result')).toHaveText('You picked 3. The answer is 1.');
});

test('Listening: a test added again is updated, keeping your answers; deleting it takes them too', async ({ page, request }) => {
  expect((await request.post('/api/listening/tests', { data: { tests: [TEST_FILE] } })).ok()).toBeTruthy();
  const today = await (await request.get(`/api/listening/today?dayStart=${encodeURIComponent(new Date(Date.now() - 3600_000).toISOString())}`)).json();
  expect((await request.post(`/api/listening/questions/${today.questions[0].id}/answer`, { data: { picked: 3 } })).ok()).toBeTruthy();

  await page.goto('/#/listening');
  const file = page.getByTestId('listening-file');
  await file.setInputFiles({ name: 'n5-1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...TEST_FILE, title: 'N5 practice test 1 (checked)' })) });
  await expect(page.getByTestId('listening-added')).toHaveText('1 test updated.');
  await expect(page.getByTestId('listening-test')).toContainText('N5 practice test 1 (checked)');
  await expect(page.getByTestId('listening-test')).toContainText('1 of 4 questions answered, 1 right');

  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Delete test' }).click();
  await expect(page.getByTestId('listening-empty')).toBeVisible();
});

test('Listening: the exam, a whole test in a row, each answer timed, then the score by part and the answers', async ({ page, request }, testInfo) => {
  expect((await request.post('/api/listening/tests', { data: { tests: [TEST_FILE] } })).ok()).toBeTruthy();
  await page.goto('/');
  await expect(page.getByTestId('listening-exam-due')).toHaveText('An exam is due: a whole test, timed');
  await page.goto('/#/listening');
  const card = page.getByTestId('listening-exam-card');
  await expect(card.getByTestId('listening-exam-start')).toHaveText('Take the exam: N5 practice test 1, 4 questions, about 3 min');
  await shot(page, testInfo, '199-listening-exam-card');
  await card.getByTestId('listening-exam-start').click();
  await page.getByTestId('listening-exam-begin').click();

  // The first plays on a tap; each answer picked plays the next by itself.
  await expect(page.getByTestId('listening-exam-position')).toHaveText('1 of 4');
  await expect(page.getByTestId('listening-exam-pick-1')).toHaveCount(0);
  await page.getByTestId('listening-exam-play').click();
  await expect(page.getByTestId('listening-exam-left')).toContainText('s left');
  await shot(page, testInfo, '200-listening-exam-pick');
  await page.getByTestId('listening-exam-pick-3').click();
  await expect(page.getByTestId('listening-exam-position')).toHaveText('2 of 4');
  await page.getByTestId('listening-exam-pick-2').click();
  // Part 3: the time runs out, no answer; the next plays.
  await expect(page.getByTestId('listening-exam-position')).toHaveText('3 of 4');
  await expect(page.getByTestId('listening-exam-left')).toBeVisible();
  await expect(page.getByTestId('listening-exam-position')).toHaveText('4 of 4', { timeout: 12_000 });
  await page.getByTestId('listening-exam-pick-2').click();

  // The score: part 3's answer isn't in the file, so it's to tell.
  await expect(page.getByTestId('listening-exam-score')).toHaveText('2 of 3 right, 1 to tell');
  await expect(page.getByTestId('listening-exam-part')).toHaveText(['問題1 Task1 of 2', '問題3 What do you say 1 to tell', '問題4 Quick reply1 of 1']);
  await expectNoHorizontalScroll(page);
  await shot(page, testInfo, '201-listening-exam-score');
  await page.getByTestId('listening-exam-review').click();
  await expect(page.getByTestId('listening-result')).toHaveText('Right: 3.');
  await page.getByTestId('listening-next').click();
  await expect(page.getByTestId('listening-result')).toHaveText('You picked 2. The answer is 1.');

  // Taken: on the card with its score, the next not due for two weeks (and no test left to take).
  await page.goto('/#/listening');
  await expect(card.getByTestId('listening-exams-taken')).toContainText('2 of 3 right, 1 to tell');
  await expect(card.getByTestId('listening-exam-none')).toBeVisible();
});
