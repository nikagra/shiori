import { expect, test } from '@playwright/test';
import { resetDb, tab } from './helpers';

// The bottom bar (Mikita, 30 Dec: on the iPhone it stayed mid-screen and
// scrolled away with the Listening page): it sticks to the bottom of the
// screen however far you scroll, and every tab's label fits.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

test('the tab bar stays at the bottom of the screen while you scroll, its labels whole', async ({ page }) => {
  await page.goto('/#/listening');
  const bar = page.getByRole('navigation', { name: 'Main' });
  await expect(tab(page, 'Listening')).toHaveAttribute('aria-current', 'page');
  // A long page, so there's something to scroll.
  await page.evaluate(() => {
    const filler = document.createElement('div');
    filler.style.height = '3000px';
    document.querySelector('main')!.appendChild(filler);
  });
  const height = page.viewportSize()!.height;
  for (const y of [0, 800, 100_000]) {
    await page.evaluate((to) => window.scrollTo(0, to), y);
    const box = (await bar.boundingBox())!;
    expect(Math.round(box.y + box.height)).toBe(height);
  }
  const cut = await bar.locator('a').evaluateAll((links) => links.filter((a) => a.scrollWidth > a.clientWidth).map((a) => a.textContent));
  expect(cut).toEqual([]);
});
