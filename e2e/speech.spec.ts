import { expect, test } from '@playwright/test';
import { resetDb } from './helpers';

// Speech (src/speech.ts) with the browser's speech replaced by a recorder.
// A browser can hold words while its tab is hidden and then play them all at
// once (Mikita, 3 Dec): a hidden tab says nothing, leaving a screen stops its
// word, and a word that waited too long in the queue is dropped.

test.beforeEach(async ({ request, page }) => {
  await resetDb(request);
  await page.addInitScript(() => {
    const log: string[] = [];
    let hidden = false;
    Object.defineProperty(document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible') });
    const w = window as unknown as { speechLog: string[]; speechDelay: number; setHidden: (h: boolean) => void };
    w.speechLog = log;
    w.speechDelay = 0;
    w.setHidden = (h) => {
      hidden = h;
      document.dispatchEvent(new Event('visibilitychange'));
    };
    const synth = {
      speaking: false,
      pending: false,
      getVoices: () => [],
      resume: () => undefined,
      cancel: () => {
        log.push('cancel');
        synth.speaking = false;
      },
      speak: (u: SpeechSynthesisUtterance) => {
        log.push(`speak ${u.text}`);
        synth.speaking = true;
        // The browser starts it after `speechDelay` ms, as a stuck queue would.
        setTimeout(() => u.onstart?.(new Event('start') as SpeechSynthesisEvent), w.speechDelay);
      },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth });
  });
});

const log = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { speechLog: string[] }).speechLog.slice());

test('a word is said on a tap, and not from a hidden tab, a screen you left or a stuck queue', async ({ page, request }) => {
  expect((await request.post('/api/lists', { data: { name: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  expect((await request.post('/api/import', { data: { text: '夜/よる - night', list: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  await page.goto('/#/kanji-test');
  // Only lesson 10 (夜), only Reading.
  await page.getByRole('button', { name: 'Pick none' }).click();
  await page.getByTestId('kanji-lesson').nth(9).getByRole('checkbox').check();
  for (const kind of ['Writing', 'Look-alikes', 'Meaning']) await page.getByRole('button', { name: kind, exact: true }).click();
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByLabel('Answer in kana').fill('よる');
  await page.getByRole('button', { name: 'Check' }).click();
  const speaker = page.getByTestId('kanji-question').getByRole('button', { name: 'Play audio' });

  await speaker.click();
  expect(await log(page)).toEqual(['speak よる']);

  // Hiding the tab stops it; a hidden tab doesn't start one.
  await page.evaluate(() => (window as unknown as { setHidden: (h: boolean) => void }).setHidden(true));
  expect(await log(page)).toEqual(['speak よる', 'cancel']);
  await speaker.click();
  expect(await log(page)).toEqual(['speak よる', 'cancel']);
  await page.evaluate(() => (window as unknown as { setHidden: (h: boolean) => void }).setHidden(false));

  // A word the browser starts long after it was asked for is dropped.
  await page.evaluate(() => ((window as unknown as { speechDelay: number }).speechDelay = 2500));
  await speaker.click();
  await expect.poll(() => log(page), { timeout: 5000 }).toEqual(['speak よる', 'cancel', 'speak よる', 'cancel']);

  // Leaving the screen stops what it was saying.
  await page.evaluate(() => ((window as unknown as { speechDelay: number }).speechDelay = 0));
  await speaker.click();
  await page.goto('/#/');
  await expect.poll(() => log(page)).toEqual(['speak よる', 'cancel', 'speak よる', 'cancel', 'speak よる', 'cancel']);
});
