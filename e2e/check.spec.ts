import { type Page, expect, test } from '@playwright/test';

/** Answers each visible question. Anything not listed gets the given default. */
async function run(page: Page, url: string, answers: Record<string, string | string[]>) {
  await page.goto(url);
  for (let i = 0; i < 14; i++) {
    if (await page.locator('[data-result]').isVisible()) return;
    const key = (await page.locator('[data-q]:visible').getAttribute('data-q'))!;
    for (const v of [answers[key] ?? 'no'].flat()) await tick(page, key, v);
    await page.locator('[type=submit]').click();
  }
}
/** An activity may be inside a closed sector. */
async function tick(page: Page, key: string, value: string) {
  const input = page.locator(`[data-q="${key}"] input[value="${value}"]`);
  const sector = page.locator('details:not([open])').filter({ has: page.locator(`input[value="${value}"]`) });
  if (key === 'activities' && (await sector.count())) await sector.locator('summary').click();
  await input.check();
}
const small = {
  kind: 'company', activities: 'food', jurisdiction: 'yes', staff: 'lt50', turnover: 'le10', assets: 'le10', sameSizeLastYear: 'yes',
};
const heading = (page: Page) => page.locator('[data-result] [data-main]:visible h2');

test('small food producer reaches probably not covered and the basics page', async ({ page }) => {
  await run(page, '/proverka/', small);
  await expect(heading(page)).toHaveText('Законът вероятно не важи за вас');
  await expect(heading(page)).toBeFocused();
  await expect(page.locator('[data-group=articles]')).toContainText('чл. 4, т. 2');
  await page.getByRole('link', { name: 'Вижте десетте мерки' }).click();
  await expect(page).toHaveURL('/dostavchici/');
});
test('medium hospital reaches likely important and the duties', async ({ page }) => {
  await run(page, '/en/check/', { ...small, activities: 'healthcare', staff: '50to249' });
  await expect(heading(page)).toHaveText('The Act likely applies to you as an important entity');
  await page.getByRole('link', { name: 'See the duties' }).click();
  await expect(page).toHaveURL('/en/duties/');
});
test('all unknown gives a careful answer with things to look up', async ({ page }) => {
  await run(page, '/en/check/', {
    ...Object.fromEntries(
      ['activities', 'jurisdiction', 'designated', 'staff', 'turnover', 'assets', 'sameSizeLastYear', 'groupLinks',
        'electronicPublicServices', 'criticalResearch', 'soleProvider', 'safetyImpact'].map((k) => [k, 'unknown'])),
    kind: 'company',
  });
  await expect(heading(page)).toHaveText('The Act may apply to you');
  expect(await page.locator('[data-group=findOut] li:visible').count()).toBeGreaterThan(4);
});
test('a small clinic with online requests is not told it is outside the Act', async ({ page }) => {
  await run(page, '/en/check/', { ...small, activities: 'healthcare', electronicPublicServices: 'yes' });
  await expect(heading(page)).toHaveText('The Act may apply to you');
  await expect(page.locator('[data-group=findOut] li:visible')).toHaveText([/E-Government Act/]);
});
test('a public body gets its result after one question', async ({ page }) => {
  await run(page, '/en/check/', { kind: 'public-body' });
  await expect(heading(page)).toContainText('we do not describe your case yet');
});
test('changing an earlier answer removes the effect of hidden ones', async ({ page }) => {
  await run(page, '/en/check/', { ...small, soleProvider: 'yes' });
  await expect(heading(page)).toHaveText('The Act may apply to you');
  await page.getByRole('button', { name: 'Change your answers' }).click();
  await page.locator('[type=submit]').click();
  await page.locator('input[value=none]').check();
  await expect(page.locator('input[value=food]')).not.toBeChecked();
  for (let i = 0; i < 12 && !(await page.locator('[data-result]').isVisible()); i++) await page.locator('[type=submit]').click();
  await expect(heading(page)).toHaveText('The Act probably does not apply to you');
  await expect(page.locator('.answers')).not.toContainText('only one in the country');
});
test('the establishment question follows the activity', async ({ page }) => {
  await page.goto('/en/check/');
  await page.locator('input[value=company]').check();
  await page.locator('[type=submit]').click();
  await tick(page, 'activities', 'cloud');
  await page.locator('[type=submit]').click();
  await expect(page.locator('[data-q=jurisdiction] h2:visible')).toContainText('main establishment');
  await expect(page.locator('[data-q=jurisdiction] h2:visible')).toBeFocused();
});
test('a missing answer is explained', async ({ page }) => {
  await page.goto('/en/check/');
  await page.locator('[type=submit]').click();
  await expect(page.getByRole('alert')).toHaveText('Choose an answer to continue.');
});
test('whole check works by keyboard', async ({ page }) => {
  await page.goto('/en/check/');
  const reach = async (selector: string) => {
    for (let i = 0; i < 90; i++) {
      if (await page.locator(selector).evaluate((e) => e === document.activeElement)) return;
      await page.keyboard.press('Tab');
    }
    throw new Error(`cannot reach ${selector}`);
  };
  await reach('input[value=company]');
  await page.keyboard.press('Space');
  await reach('[type=submit]');
  await page.keyboard.press('Enter');
  await reach('input[value=none]');
  await page.keyboard.press('Space');
  await reach('[type=submit]');
  await page.keyboard.press('Enter');
  for (let i = 0; i < 9; i++) {
    const key = await page.locator('[data-q]:visible').getAttribute('data-q');
    await reach(`[data-q="${key}"] input >> nth=0`);
    await page.keyboard.press('Space');
    await reach('[type=submit]');
    await page.keyboard.press('Enter');
  }
  await expect(heading(page)).toBeFocused();
});
test('answers leave no trace', async ({ page, context }) => {
  const outside: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1:4399/') && !r.url().startsWith('data:')) outside.push(r.url()); });
  const sent: string[] = [];
  page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
  await run(page, '/proverka/', small);
  expect(outside).toEqual([]);
  expect(sent).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  expect(new URL(page.url()).search).toBe('');
});
test('the browser back button goes back one question and keeps the answers', async ({ page }) => {
  await run(page, '/en/check/', small);
  await page.goBack();
  await expect(page.locator('[data-q=safetyImpact]')).toBeVisible();
  await page.goBack();
  await expect(page.locator('[data-q=soleProvider] input[value=no]')).toBeChecked();
  await page.goForward();
  await page.goForward();
  await expect(heading(page)).toHaveText('The Act probably does not apply to you');
  expect(new URL(page.url()).search + new URL(page.url()).hash).toBe('');
  expect(JSON.stringify(await page.evaluate(() => history.state))).not.toMatch(/food|lt50|le10/);
});
test('the skip link keeps the question and the result', async ({ page }) => {
  await page.goto('/en/check/');
  await tick(page, 'kind', 'company');
  await page.locator('[type=submit]').click();
  await expect(page.locator('[data-q=activities]')).toBeVisible();
  await page.locator('.skip').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
  await expect(page.locator('[data-q=activities]')).toBeVisible();
  await tick(page, 'activities', 'food');
  await page.locator('[type=submit]').click();
  await expect(page.locator('[data-q=activities]')).toBeHidden();
  await page.goBack();
  await expect(page.locator('[data-q=activities]')).toBeVisible();

  await run(page, '/en/check/', small);
  await page.locator('.skip').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
  await expect(page.locator('[data-result]')).toBeVisible();
});

test('forward after starting again cannot skip questions', async ({ page }) => {
  await run(page, '/en/check/', small);
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.goBack();
  await expect(page.locator('[data-q=kind]')).toBeVisible();
});
test('the establishment answer is asked again when the question changes', async ({ page }) => {
  await run(page, '/en/check/', small);
  await page.getByRole('button', { name: 'Change your answers' }).click();
  await page.locator('[type=submit]').click();
  await tick(page, 'activities', 'cloud');
  await page.locator('[type=submit]').click();
  await expect(page.locator('[data-q=jurisdiction] input:checked')).toHaveCount(0);
});
test('the missing answer message is visible on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/en/check/');
  await page.locator('input[value=company]').check();
  await page.locator('[type=submit]').click();
  await page.locator('[type=submit]').click();
  await expect(page.getByRole('alert')).toBeInViewport();
});
test('every step and the result have one main heading', async ({ page }) => {
  await page.goto('/en/check/');
  await expect(page.locator('h1:visible')).toHaveCount(1);
  await page.locator('input[value=company]').check();
  await page.locator('[type=submit]').click();
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await run(page, '/en/check/', small);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
});
test('the activities are grouped under the name of their sector', async ({ page }) => {
  await page.goto('/en/check/');
  await page.locator('input[value=company]').check();
  await page.locator('[type=submit]').click();
  await page.locator('summary').filter({ hasText: 'Health' }).click();
  const healthcare = page.getByRole('group', { name: 'Health', exact: true });
  await expect(healthcare.locator('input[value=healthcare]')).toBeVisible();
  await expect(healthcare.locator('input[value=food]')).toHaveCount(0);
});
test('the sectors are closed, and the two other answers are always in sight', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/en/check/');
  await page.locator('input[value=company]').check();
  await page.locator('[type=submit]').click();
  await expect(page.locator('input[value=food]')).toBeHidden();
  await expect(page.getByLabel('None of these')).toBeVisible();
  await expect(page.locator('[data-q=activities]').getByLabel('I do not know')).toBeVisible();
  await tick(page, 'activities', 'food');
  const sector = page.locator('details').filter({ has: page.locator('input[value=food]') });
  await expect(sector.locator('[data-count]')).toHaveText('1 ticked');
  await page.getByLabel('None of these').check();
  await expect(sector.locator('[data-count]')).toHaveText('');
});
test('a missing activity moves the focus to the first sector', async ({ page }) => {
  await page.goto('/en/check/');
  await page.locator('input[value=company]').check();
  await page.locator('[type=submit]').click();
  await page.locator('[type=submit]').click();
  await expect(page.locator('[data-q=activities] summary').first()).toBeFocused();
});
test('on a phone each question starts at the top of the window', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/proverka/');
  await page.locator('input[value=company]').check();
  await page.locator('[type=submit]').click();
  await expect(page.locator('[data-q=activities] h2:visible')).toBeFocused();
  expect((await page.locator('[data-q=activities] h2:visible').boundingBox())!.y).toBeLessThan(160);
});
test('one answer can be changed without walking through the rest', async ({ page }) => {
  await run(page, '/en/check/', small);
  await page.locator('[data-answers] summary').click();
  await page.getByRole('button', { name: /^Change, .*staff|^Change, .*people/i }).first().click();
  await expect(page.locator('[data-q=staff]')).toBeVisible();
  await page.locator('input[name=staff][value="50to249"]').check();
  await page.getByRole('button', { name: 'Show the result' }).click();
  await expect(heading(page)).toHaveText('The Act likely applies to you as an important entity');
});
test('a changed answer that opens a new question leads to that question', async ({ page }) => {
  await run(page, '/en/check/', { ...small, activities: 'none' });
  await page.locator('[data-answers] summary').click();
  await page.getByRole('button', { name: /^Change, .*what .*do/i }).first().click();
  await tick(page, 'activities', 'cloud');
  await page.locator('[type=submit]').click();
  await expect(page.locator('[data-result]')).toBeHidden();
  await expect(page.locator('[data-q]:visible input:checked')).toHaveCount(0);
});
test('a public body is offered the general duties', async ({ page }) => {
  await run(page, '/en/check/', { kind: 'public-body' });
  await expect(page.locator('[data-result]')).toContainText('yours may differ');
  await expect(page.getByRole('link', { name: 'See the duties' })).toBeVisible();
});
