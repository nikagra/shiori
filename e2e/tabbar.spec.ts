import { expect, test } from '@playwright/test';
import { resetDb, tab } from './helpers';

// The bottom bar with four tabs: every label fits on this phone, and when the
// bar is narrower than its labels (a wider font, a smaller phone) the tabs
// shrink and cut their labels short, rather than spill past its edge.

test.beforeEach(async ({ request }) => {
  await resetDb(request);
});

test('the tab bar fits its labels, and its tabs shrink when it is too narrow for them', async ({ page }) => {
  await page.goto('/#/listening');
  const bar = page.getByRole('navigation', { name: 'Main' });
  await expect(tab(page, 'Listening')).toHaveAttribute('aria-current', 'page');
  const cut = await bar.locator('a').evaluateAll((links) => links.filter((a) => a.scrollWidth > a.clientWidth).map((a) => a.textContent));
  expect(cut).toEqual([]);
  // Narrower than its labels (before: they spilled past the bar's edge).
  const spill = await bar.evaluate((nav) => {
    const el = nav as HTMLElement;
    el.style.right = 'auto';
    el.style.width = '200px';
    const edge = el.getBoundingClientRect().right;
    return Math.max(...[...el.querySelectorAll('a')].map((a) => a.getBoundingClientRect().right)) - edge;
  });
  expect(spill).toBeLessThanOrEqual(0);
});
