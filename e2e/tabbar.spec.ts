import { expect, test } from '@playwright/test';
import { resetDb, tab } from './helpers';

// The bottom bar with six tabs. On the iPhone a fixed bar wider than the
// screen widens the page; Chromium doesn't show that, so this
// checks the bar can shrink below the narrowest phone (the tabs shrink, not
// just share), so a wider font can't push it past the screen.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

test('the tab bar can shrink to the narrowest phone, its labels whole on this one', async ({ page }) => {
  await page.goto('/#/listening');
  const bar = page.getByRole('navigation', { name: 'Main' });
  await expect(tab(page, 'Listening')).toHaveAttribute('aria-current', 'page');
  const cut = await bar.locator('a').evaluateAll((links) => links.filter((a) => a.scrollWidth > a.clientWidth).map((a) => a.textContent));
  expect(cut).toEqual([]);
  // As narrow as the bar can get (before the fix: 329px, the labels' own widths).
  const narrowest = await bar.evaluate((nav) => {
    const el = nav as HTMLElement;
    el.style.width = 'min-content';
    el.style.right = 'auto';
    return el.getBoundingClientRect().width;
  });
  expect(narrowest).toBeLessThanOrEqual(320);
});
