import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type APIRequestContext, type Page, type TestInfo } from '@playwright/test';

export const FIXTURE = join(import.meta.dirname, '..', 'test', 'fixtures', 'renshuu_custom_sample.txt');

/** A list's id by its name. */
export async function listId(request: APIRequestContext, name: string): Promise<number> {
  const lists = (await (await request.get(`/api/lists?dayStart=${new Date().toISOString()}&dayEnd=${new Date().toISOString()}`)).json()) as { id: number; name: string }[];
  return lists.find((l) => l.name === name)!.id;
}

export async function resetDb(request: APIRequestContext) {
  const r = await request.post('/api/test/reset');
  expect(r.ok()).toBeTruthy();
}

export function studyDay() {
  const start = new Date();
  start.setHours(4, 0, 0, 0);
  if (new Date() < start) start.setDate(start.getDate() - 1);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

/** Imports the fixture and sorts the first words through the API, to set up a state quickly. */
export async function seedWords(request: APIRequestContext, opts: { unknown: number; known?: number }) {
  const text = readFileSync(FIXTURE, 'utf8');
  expect((await request.post('/api/import', { data: { text, list: 'manga' } })).ok()).toBeTruthy();
  const triage = await (await request.get('/api/triage')).json();
  const words = triage.words as { id: number }[];
  const known = opts.known ?? 0;
  for (const w of words.slice(0, known)) await request.post(`/api/triage/${w.id}`, { data: { result: 'known' } });
  for (const w of words.slice(known, known + opts.unknown)) await request.post(`/api/triage/${w.id}`, { data: { result: 'unknown' } });
}

export interface PageWord {
  id: number;
  kana: string;
  kanji: string | null;
  coreMeaning: string;
  position: number;
}

export async function graduatePage(request: APIRequestContext, size: number) {
  const page = await (await request.post('/api/pages', { data: { size } })).json();
  const nextDayStart = studyDay().end.toISOString();
  await request.post(`/api/pages/${page.id}/complete`, { data: { stage: 'ordered', nextDayStart } });
  await request.post(`/api/pages/${page.id}/complete`, { data: { stage: 'shuffled', nextDayStart } });
  return page as { id: number; words: PageWord[] };
}

/** Fails if the page scrolls sideways: everything must fit a phone screen. */
/**
 * Holds back the second request for `url`, as a slow network would the dev
 * server's repeated load (React's StrictMode runs effects twice). The promise
 * it returns resolves once that answer has arrived.
 */
export async function slowSecond(page: Page, url: string): Promise<{ arrived: Promise<void> }> {
  let seen = 0;
  let arrived = () => {};
  const done = new Promise<void>((resolve) => (arrived = resolve));
  await page.route(url, async (route) => {
    if (++seen !== 2) return route.continue();
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
    await page.waitForTimeout(200);
    arrived();
  });
  return { arrived: done };
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/**
 * The whole page as one picture. The tab bar is fixed to the bottom of the
 * screen, which a whole-page picture would show partway down, over the
 * content, so here it sits at the end of the page, as it does when you scroll there.
 */
export async function shot(page: Page, testInfo: TestInfo, name: string) {
  const style = '.tabbar { position: static !important; }';
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true, style });
  await page.screenshot({ path: join('test-results', 'screens', testInfo.project.name, `${name}.png`), fullPage: true, style });
}

/** After a miss (page drill or review): type the word once while looking at it, to go on. */
export async function typeItOnce(page: Page, kana: string) {
  const once = page.getByRole('region', { name: 'Type it once' });
  await once.getByLabel('Type the word').fill(kana);
  await once.getByRole('button', { name: 'Check' }).click();
}

/** A tab of the bottom bar: Today, Study, Listening or Reading. */
export const tab = (page: Page, name: 'Today' | 'Study' | 'Listening' | 'Reading') => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true });

/** Words, Kanji, Pairs or Grammar, through the Study tab: its card's heading opens it. */
export async function openStudy(page: Page, kind: 'Words' | 'Kanji' | 'Pairs' | 'Grammar') {
  await tab(page, 'Study').click();
  await page.getByRole('region', { name: kind }).getByRole('link').first().click();
  await expect(page.getByRole('heading', { level: 1, name: kind })).toBeVisible();
  await expect(page.getByRole('link', { name: '‹ Study' })).toHaveAttribute('href', '#/study');
}

/** Sakura N4's word list with 明るい and 夜, both looked up (for their furigana), and 明 (L2) and 夜 (L10) introduced yesterday. */
export async function introduced(request: APIRequestContext) {
  expect((await request.post('/api/lists', { data: { name: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  const text = '明るい/あかるい - bright\n夜/よる - night';
  expect((await request.post('/api/import', { data: { text, list: 'Sakura Kanji Vocab' } })).ok()).toBeTruthy();
  for (let i = 0; i < 5; i++) {
    const r = await (await request.post('/api/dict/look-up')).json();
    if (r.remaining === 0) break;
  }
  const [sakura] = (await (await request.get('/api/kanji-courses')).json()) as { id: number }[];
  expect((await request.put(`/api/kanji-courses/${sakura.id}`, { data: { listId: await listId(request, 'Sakura Kanji Vocab') } })).ok()).toBeTruthy();
  expect((await request.put('/api/kanji/introduced', { data: { kanji: ['夜', '明'], introduced: true } })).ok()).toBeTruthy();
  expect((await request.post('/api/test/kanji-due')).ok()).toBeTruthy();
}
