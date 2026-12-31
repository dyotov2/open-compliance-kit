import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { site } from '../src/config/site';

const pages = [
  ['/', '/en/'], ['/proverka/', '/en/check/'], ['/zadalzheniya/', '/en/duties/'], ['/zadalzheniya/23-5-2/', '/en/duties/23-5-2/'],
  ['/dostavchici/', '/en/supplier-basics/'], ['/sanktsii/', '/en/penalties/'], ['/za-proekta/', '/en/about/'],
] as const;

for (const [bg, en] of pages)
  for (const [url, lang, twin] of [[bg, 'bg', en], [en, 'en', bg]] as const)
    test(`${url} is sound`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.clock.setFixedTime(new Date(site.lastReview));
      const response = (await page.goto(url))!;
      expect(response.status()).toBe(200);
      // The hosting policy blocks inline style and event attributes.
      expect((await response.text()).match(/<[^>]+\s(style|on[a-z]+)="[^"]*"/g)).toBeNull();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('a.lang')).toHaveAttribute('href', twin);
      await expect(page.locator('[data-draft]')).toBeVisible();
      await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
      await expect(page.locator('[data-stale]')).toBeHidden();
      if (!url.includes('za-proekta') && !url.includes('about')) await expect(page.locator('body')).not.toContainText('Calibre');
      else await expect(page.locator('main')).toContainText('Calibre');
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      await page.setViewportSize({ width: 360, height: 740 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
      // Text at twice the size still fits, for people who enlarge it.
      await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
      expect(errors).toEqual([]);
    });

test('stale warning appears when the browser clock is a year ahead', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-12-23'));
  await page.goto('/en/duties/');
  await expect(page.locator('[data-stale]')).toBeVisible();
});
test('without JavaScript the visitor is told to look at the date', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto('http://127.0.0.1:4399/en/duties/');
  await expect(page.locator('header')).toContainText('more than six months');
});
test('printed duties page shows every duty and hides navigation', async ({ page }) => {
  await page.goto('/en/duties/');
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('.duty-body:visible')).toHaveCount(26);
  await expect(page.locator('header nav')).toBeHidden();
});
test('every internal link works', async ({ page, request }) => {
  const seen = new Set<string>();
  for (const [bg, en] of pages)
    for (const url of [bg, en]) {
      await page.goto(url);
      for (const h of await page.locator('a[href^="/"]').evaluateAll((l) => l.map((a) => a.getAttribute('href')!.split('#')[0]!))) seen.add(h);
    }
  expect(seen.size).toBeGreaterThan(60);
  for (const u of seen) expect((await request.get(u)).status(), u).toBe(200);
});
test('the start page of an installed Probo is not part of the website', async ({ request }) => {
  expect((await request.get('/start/')).status()).toBe(404);
});
test('the page that does not exist names no other language version', async ({ page }) => {
  await page.goto('/nothing-here/');
  await expect(page.locator('h1')).toHaveText('Няма такава страница');
  await expect(page.locator('link[rel=alternate]')).toHaveCount(0);
});
test('links that stand alone are easy to press on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const [url, name] of [['/en/', 'See the duties'], ['/en/duties/', 'Download the file for Probo (JSON)'], ['/en/duties/23-5-2/', 'Back to all duties']] as const) {
    await page.goto(url);
    expect((await page.getByRole('link', { name }).boundingBox())!.height).toBeGreaterThanOrEqual(30);
  }
});
test('the first section keeps its distance from the introduction', async ({ page }) => {
  await page.goto('/en/duties/');
  const above = (await page.locator('main > .stack').boundingBox())!;
  expect((await page.locator('#management').boundingBox())!.y - above.y - above.height).toBeGreaterThan(30);
});
