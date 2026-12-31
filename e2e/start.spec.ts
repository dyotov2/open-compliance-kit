import AxeBuilder from '@axe-core/playwright';
import { type Page, expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

test.use({ timezoneId: 'Europe/Sofia', baseURL: 'http://127.0.0.1:4398', permissions: ['clipboard-read', 'clipboard-write'] });

const BG = 'Закон за киберсигурност (България)';
const EN = 'Cybersecurity Act (Bulgaria)';
const empty = { product: null, architecture: null, team: null, processes: null, customers: null };
const described = { ...empty, product: 'Счетоводен софтуер' };
const pageInfo = { hasNextPage: false, endCursor: null };
const edges = (nodes: unknown[]) => ({ totalCount: nodes.length, pageInfo, edges: nodes.map((node) => ({ node })) });
const task = (name: string, state = 'TODO', deadline: string | null = null) => ({ name, state, deadline });
const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString();

interface State {
  signedIn: boolean; fail: boolean; needsPassword: boolean; importFails: boolean; importedByOther: boolean;
  /** A part of the data, or the import, that this person's role may not use. */
  forbidden: string | null;
  companies: { id: string; name: string }[]; inviting: { id: string; name: string }[];
  data: Record<string, { context: object | null; framework: string | null; duties: number[]; tasks: object[]; drafts: number; edited?: number; retitled?: number; published?: number }>;
  imports: string[];
}
/** Answers like Probo v0.380.0 does. The shapes were recorded from a real installation. */
async function probo(page: Page, over: Partial<State> = {}, company: Partial<State['data'][string]> = {}) {
  const s: State = {
    signedIn: true, fail: false, needsPassword: false, importFails: false, importedByOther: false, forbidden: null, imports: [],
    companies: [{ id: 'org-1', name: 'Примерна Сметка ООД' }], inviting: [],
    data: { 'org-1': { context: empty, framework: null, duties: [], tasks: [], drafts: 0, ...company } }, ...over,
  };
  let assumed = '';
  await page.route('**/api/**', async (route) => {
    const console = route.request().url().includes('/console/');
    const body = route.request().postData() ?? '';
    const reply = (data: unknown, status = 200) => route.fulfill({ status, json: { data } });
    const refuse = (code: string, status = 200) => route.fulfill({ status, json: { errors: [{ message: code, extensions: { code } }], data: null } });
    if (s.fail) return route.fulfill({ status: 502, body: 'Bad gateway' });
    if (!s.signedIn) return refuse('UNAUTHENTICATED', console ? 401 : 200);
    if (s.forbidden && body.includes(s.forbidden)) return refuse('FORBIDDEN');
    if (body.includes('importFramework')) {
      // Probo refuses a second framework with the same id in one company.
      if (s.importedByOther) Object.assign(s.data[assumed]!, { framework: BG, duties: [0, 0] });
      if (s.importFails || s.importedByOther) return refuse('INTERNAL');
      s.imports.push(body);
      await new Promise((r) => setTimeout(r, 150));
      Object.assign(s.data[assumed]!, { framework: body.includes(BG) ? BG : EN, duties: [0, 0] });
      return reply({ importFramework: { frameworkEdge: { node: { id: 'fw' } } } });
    }
    const { query, variables } = JSON.parse(body);
    if (query.includes('assumeOrganizationSession')) {
      assumed = variables.i.organizationId;
      return reply({ assumeOrganizationSession: { result: { __typename: s.needsPassword ? 'PasswordRequired' : 'OrganizationSessionCreated' } } });
    }
    if (query.includes('viewer'))
      return reply({ viewer: { profiles: { edges: s.companies.map((organization) => ({ node: { organization } })) }, invitingOrganizations: s.inviting } });
    if (!assumed) return refuse('ASSUMPTION_REQUIRED');
    if (query.includes('internalControls')) {
      const d = Object.values(s.data).find((c) => c.framework)!;
      return reply({ node: { controls: edges(d.duties.map((totalCount) => ({ internalControls: { totalCount } }))) } });
    }
    const d = s.data[variables.id]!;
    // Two pages of each list, so that reading only the first one shows.
    const second = variables.after === 'more';
    const paged = (list: unknown[]) => {
      const half = Math.ceil(list.length / 2);
      return { ...edges(second ? list.slice(half) : list.slice(0, half)), pageInfo: { hasNextPage: !second && list.length > 1, endCursor: 'more' } };
    };
    if (query.includes('documents')) {
      const details = { title: 'Политика', classification: 'INTERNAL', documentType: 'POLICY', orientation: 'PORTRAIT' };
      const document = (n: number, currentPublishedMajor: number | null, status?: string, title = details.title) => Array.from({ length: n }, () => ({
        ...details, title, latestPublishedVersion: currentPublishedMajor ? details : null,
        currentPublishedMajor, history: edges([{ versions: status ? [{ status }] : [] }]),
      }));
      return reply({ node: { documents: paged([...document(d.published ?? 2, 1, 'PUBLISHED'), ...document(d.drafts, null), ...document(d.edited ?? 0, 1), ...document(d.retitled ?? 0, 1, 'PUBLISHED', 'Ново име')]) } });
    }
    return reply({ node: {
      context: d.context, tasks: paged(d.tasks),
      frameworks: edges([
        { id: 'other', name: 'NIS 2', controls: edges([{ description: 'Policies' }]) },
        { id: 'empty', name: 'Празна', controls: edges([]) },
        ...(d.framework ? [{ id: 'fw', name: d.framework, controls: edges([{ description: 'Текст.\n\nКак да започнете с малък бюджет\nТекст.' }]) }] : []),
      ]),
    } });
  });
  return s;
}
const remember = (page: Page, result: string | null, connected = false) =>
  page.addInitScript(([r, c]) => {
    if (localStorage.length) return;
    if (r) localStorage.setItem('result', JSON.stringify({ 'org-1': r }));
    if (c) localStorage.setItem('connected', 'yes');
  }, [result, connected] as const);
const step = (page: Page) => page.locator('[data-step]:visible');
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
const figure = (page: Page, key: string) => page.locator(`[data-figure="${key}"]`);

const full = {
  context: described, framework: BG, duties: [1, 0, 2],
  tasks: [task('По-късна', 'TODO', day(20)), task('Без срок'), task('Готова', 'DONE', day(-9)), task('Двустепенно влизане', 'IN_PROGRESS', day(-2))], drafts: 7,
};

for (const [url, lang] of [['/start/', 'bg'], ['/start/en/', 'en']] as const) {
  const stages: [string, string | null, boolean, object][] = [
    ['result', null, false, {}],
    ['duties', 'important', false, {}],
    ['connect', 'important', false, { framework: BG, duties: [0] }],
    ['connect', 'not-covered', false, {}],
    ['context', 'important', true, { framework: EN, duties: [0] }],
    ['plan', 'important', true, { framework: BG, duties: [0], context: described }],
    ['work', 'important', true, full],
  ];
  for (const [name, result, connected, data] of stages)
    test(`${lang}: the one next step is ${name} for ${result}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await probo(page, {}, data);
      await remember(page, result, connected);
      const response = (await page.goto(url))!;
      expect((await response.text()).match(/<[^>]+\s(style|on[a-z]+)="[^"]*"/g)).toBeNull();
      await expect(step(page)).toHaveCount(1);
      await expect(step(page)).toHaveAttribute('data-step', name);
      await expect(page.locator('main .button:not(.quiet):visible')).toHaveCount(1);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('[data-draft]')).toBeVisible();
      await expect(page.locator('main')).not.toContainText(/[–—!%]|\{|undefined/);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      await page.setViewportSize({ width: 375, height: 740 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
      await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
      expect(errors).toEqual([]);
    });
}

test('without a sign-in the page leads to Probo and back', async ({ page }) => {
  await probo(page, { signedIn: false });
  await page.goto('/start/en/');
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/auth/login?continue=http%3A%2F%2F127.0.0.1%3A4398%2Fstart%2Fen%2F');
  await expect(page.locator('[data-done]')).toBeHidden();
  await expect(step(page)).toHaveCount(0);
});
test('a company that asks for the password again leads to the sign-in', async ({ page }) => {
  await probo(page, { needsPassword: true });
  await page.goto('/start/en/');
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});
test('the figures are those in Probo, across pages', async ({ page }) => {
  await probo(page, {}, full);
  await remember(page, 'important', true);
  await page.goto('/start/');
  await expect(page.locator('[data-company]')).toHaveText('Примерна Сметка ООД');
  for (const [key, value] of Object.entries({ company: 'записано', duties: '3', linked: '2', tasksDone: '1', tasksOpen: '3', tasksLate: '1', drafts: '7' }))
    await expect(figure(page, key), key).toHaveText(value);
  await expect(step(page)).toContainText('Двустепенно влизане');
  await expect(step(page)).toContainText('Срокът беше');
  await expect(step(page).getByRole('link')).toHaveAttribute('href', '/organizations/org-1/tasks');
});
test('a published document with newer changes also waits to be published', async ({ page }) => {
  await probo(page, {}, { ...full, drafts: 2, edited: 3, retitled: 1, published: 4 });
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await expect(figure(page, 'drafts')).toHaveText('6');
});
test('a failed reading shows no figures and can be repeated', async ({ page }) => {
  const s = await probo(page, { fail: true }, full);
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await expect(page.getByRole('heading', { name: 'We could not read the data from Probo' })).toBeVisible();
  await expect(page.locator('[data-done]')).toBeHidden();
  s.fail = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(figure(page, 'duties')).toHaveText('3');
});
test('when the sign-in runs out, the old figures go away', async ({ page }) => {
  const s = await probo(page, {}, full);
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await expect(figure(page, 'duties')).toBeVisible();
  s.signedIn = false;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('[data-done]')).toBeHidden();
});
test('the figures are read again when the person comes back', async ({ page }) => {
  const s = await probo(page, {}, { ...full, tasks: [] });
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await expect(step(page)).toHaveAttribute('data-step', 'plan');
  s.data['org-1']!.tasks = [task('Turn on two-step sign-in')];
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(step(page)).toContainText('Turn on two-step sign-in');
});
test('the figures are read again when the window gets the focus', async ({ page }) => {
  const s = await probo(page, {}, full);
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await expect(figure(page, 'drafts')).toHaveText('7');
  s.data['org-1']!.drafts = 9;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(figure(page, 'drafts')).toHaveText('9');
});
test('when Probo hangs, the old figures do not stay', async ({ page }) => {
  await page.clock.install();
  await probo(page, {}, full);
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await expect(figure(page, 'drafts')).toHaveText('7');
  await page.route('**/api/**', () => {}); // never answers
  await page.evaluate(() => {
    // The browser's own timer for requests does not follow the test clock.
    AbortSignal.timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
    window.dispatchEvent(new Event('focus'));
  });
  await page.clock.fastForward(21_000);
  await expect(page.getByRole('heading', { name: 'We could not read the data from Probo' })).toBeVisible();
  await expect(page.locator('[data-done]')).toBeHidden();
});
const plan: [string, object][] = [['work', full], ['plan', { framework: BG, duties: [0], context: described }]];
for (const [state, data] of plan)
  test(`on another computer, at the step ${state}, Claude can still be connected`, async ({ page }) => {
    await probo(page, {}, data);
    await remember(page, 'important');
    await page.goto('/start/en/');
    await expect(step(page)).toHaveAttribute('data-step', state);
    await page.getByRole('button', { name: 'How to connect Claude' }).click();
    await expect(step(page)).toHaveAttribute('data-step', 'connect');
    await expect(step(page).locator('h2')).toBeFocused();
    await expect(step(page)).toContainText('are sent to Anthropic');
    await expect(page.getByRole('button', { name: 'How to connect Claude' })).toBeHidden();
    await page.getByRole('button', { name: 'I have connected Claude' }).click();
    await expect(step(page)).toHaveAttribute('data-step', state);
  });
test('the address can be opened again after pressing connected too early', async ({ page }) => {
  await probo(page, {}, { framework: BG, duties: [0] });
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await expect(step(page)).toHaveAttribute('data-step', 'context');
  await page.getByRole('button', { name: 'How to connect Claude' }).click();
  await expect(step(page)).toContainText('/api/mcp/v1');
});
test('the duties are found also when somebody renamed them in Probo', async ({ page }) => {
  await probo(page, {}, { framework: 'Нашият закон', duties: [1, 0] });
  await remember(page, 'important');
  await page.goto('/start/en/');
  await expect(step(page)).toHaveAttribute('data-step', 'connect');
  await expect(figure(page, 'duties')).toHaveText('2');
});
test('the first duty of the framework is read, not the newest control', async ({ page }) => {
  await probo(page);
  const request = page.waitForRequest((r) => (r.postData() ?? '').includes('frameworks(first'));
  await page.goto('/start/en/');
  expect((await request).postData()).toContain('controls(first:1,orderBy:{field:CREATED_AT,direction:ASC})');
});
test('a framework name with a dollar sign reaches the message unchanged', async ({ page }) => {
  await probo(page, {}, { framework: "Law $& and $$", duties: [0] });
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await page.getByRole('button', { name: 'Copy the message' }).click();
  await expect(page.locator('[data-status]')).toHaveText('Copied.');
  expect(await clipboard(page)).toContain('“Law $& and $$”');
});
for (const forbidden of ['frameworks(first', 'tasks(first']) {
  test(`a person whose role may not read ${forbidden} is told so, without a pointless retry`, async ({ page }) => {
    await probo(page, { forbidden });
    await page.goto('/start/en/');
    await expect(page.getByRole('heading', { name: 'You do not have access to this overview' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeHidden();
    await expect(page.getByRole('link', { name: 'Open Probo' })).toBeVisible();
    await expect(page.locator('[data-done]')).toBeHidden();
  });
}
test('a person who may only look is sent to the owner for the duties', async ({ page }) => {
  await probo(page, { forbidden: 'importFramework' });
  await remember(page, 'important');
  await page.goto('/start/en/');
  await page.getByRole('button', { name: 'Add the duties' }).click();
  await expect(step(page).getByRole('alert')).toHaveText('Your account may not add the duties. Ask the owner to do it.');
  await expect(page.getByRole('link', { name: 'Download the file' })).toBeHidden();
});
test('the company is opened once and not at every reading', async ({ page }) => {
  await probo(page, {}, full);
  await remember(page, 'important', true);
  let opened = 0;
  page.on('request', (r) => { if (r.postData()?.includes('assumeOrganizationSession')) opened++; });
  await page.goto('/start/en/');
  await expect(figure(page, 'drafts')).toHaveText('7');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(300);
  expect(opened).toBe(1);
});
test('a deadline shows the same day as in Probo', async ({ page }) => {
  await probo(page, {}, { ...full, tasks: [task('Краен час', 'TODO', '2126-01-15T23:59:59Z')] });
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await expect(page.locator('[data-due]')).toHaveText('Due 15 January 2126');
});
test('what was said about copying goes away with the step', async ({ page }) => {
  const s = await probo(page, {}, { framework: BG, duties: [0] });
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await page.getByRole('button', { name: 'Copy the message' }).click();
  await expect(page.locator('[data-status]')).toHaveText('Copied.');
  s.data['org-1']!.context = described;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(step(page)).toHaveAttribute('data-step', 'plan');
  await expect(page.locator('[data-status]')).toHaveText('');
});
test('without browser storage the page works for this visit', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }));
  await probo(page, {}, { framework: BG, duties: [0] });
  await page.goto('/start/en/');
  await page.getByLabel('The Act likely applies to you as an important entity').check();
  await page.getByRole('button', { name: 'Remember the result' }).click();
  await page.getByRole('button', { name: 'I have connected Claude' }).click();
  await expect(step(page)).toHaveAttribute('data-step', 'context');
});
test('coming back reads Probo once, not twice', async ({ page }) => {
  await probo(page, {}, full);
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await expect(figure(page, 'drafts')).toHaveText('7');
  let reads = 0;
  page.on('request', (r) => { if (r.postData()?.includes('viewer')) reads++; });
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(300);
  expect(reads).toBe(1);
});
test('older Safari has no checkVisibility and the page still works', async ({ page }) => {
  await page.addInitScript(() => { delete (Element.prototype as any).checkVisibility; });
  await probo(page, {}, { framework: BG, duties: [0] });
  await remember(page, 'important');
  await page.goto('/start/en/');
  await page.getByRole('button', { name: 'I have connected Claude' }).click();
  await expect(step(page)).toHaveAttribute('data-step', 'context');
  await expect(step(page).locator('h2:visible')).toBeFocused();
});
test('a change of the result can be cancelled', async ({ page }) => {
  await probo(page, {}, full);
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await page.getByRole('button', { name: 'Change the result of the check' }).click();
  await expect(step(page)).toHaveAttribute('data-step', 'result');
  await page.getByLabel('The Act probably does not apply to you').check();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(step(page)).toHaveAttribute('data-step', 'work');
  await expect(step(page).locator('h2:visible')).toBeFocused();
  expect(await page.evaluate(() => localStorage.getItem('result'))).toBe('{"org-1":"important"}');
});
test('the first choice of a result has nothing to cancel', async ({ page }) => {
  await probo(page);
  await page.goto('/start/en/');
  await expect(step(page)).toHaveAttribute('data-step', 'result');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeHidden();
  await expect(step(page)).toContainText('kept only in this browser');
});
test('after a failed retry the focus stays with the message', async ({ page }) => {
  const s = await probo(page, { fail: true });
  await page.goto('/start/en/');
  const again = page.getByRole('button', { name: 'Try again' });
  await again.click();
  await expect(page.getByRole('heading', { name: 'We could not read the data from Probo' })).toBeFocused();
  s.fail = false;
  s.signedIn = false;
  await again.click();
  await expect(page.getByRole('heading', { name: 'Sign in to start' })).toBeFocused();
});
test('when the part with the focus goes away, the focus moves to what replaced it', async ({ page }) => {
  const s = await probo(page, {}, full);
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await page.getByRole('button', { name: 'Copy a question for Claude' }).focus();
  s.signedIn = false;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('heading', { name: 'Sign in to start' })).toBeFocused();
});
test('reading again does not take the focus from where the person is', async ({ page }) => {
  const s = await probo(page, {}, full);
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  const button = page.getByRole('button', { name: 'Copy a question for Claude' });
  await button.focus();
  s.data['org-1']!.drafts = 9;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(figure(page, 'drafts')).toHaveText('9');
  await expect(button).toBeFocused();
});
test('an invited colleague is sent to the page with Join', async ({ page }) => {
  await probo(page, { companies: [], inviting: [{ id: 'org-1', name: 'Примерна Сметка ООД' }] });
  await page.goto('/start/en/');
  await expect(page.getByRole('heading', { name: 'First join the company' })).toBeVisible();
  await expect(page.locator('main').getByRole('link', { name: 'Open Probo' })).toHaveAttribute('href', '/?probo=1');
});
test('an account without a company is told whom to ask', async ({ page }) => {
  await probo(page, { companies: [] });
  await page.goto('/start/en/');
  await expect(page.locator('main')).toContainText('Ask the owner to add you');
});
test('with two companies the figures and results never mix', async ({ page }) => {
  const two = { context: empty, framework: null, duties: [], tasks: [], drafts: 0 };
  await probo(page, { companies: [{ id: 'org-1', name: 'Първа ООД' }, { id: 'org-2', name: 'Втора ООД' }], data: { 'org-1': full, 'org-2': two } });
  await remember(page, 'important', false);
  await page.goto('/start/en/');
  await expect(page.locator('[data-done]')).toBeHidden();
  await page.getByRole('link', { name: 'Втора ООД' }).click();
  await expect(page.locator('[data-company]')).toHaveText('Втора ООД');
  await expect(step(page)).toHaveAttribute('data-step', 'result');
  await expect(figure(page, 'tasksOpen')).toHaveText('0');
  await page.reload();
  await expect(page.locator('[data-company]')).toHaveText('Втора ООД');
  await page.locator('a.lang').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'bg');
  await expect(page.locator('[data-company]')).toHaveText('Втора ООД');
});
test('a task name with HTML is shown as text', async ({ page }) => {
  const name = '<img src=x onerror=alert(1)>';
  await probo(page, {}, { ...full, tasks: [task(name)] });
  await remember(page, 'important', true);
  await page.goto('/start/');
  await expect(step(page)).toContainText(name);
  await expect(page.locator('main img')).toHaveCount(0);
});
test('no open tasks is not called compliance', async ({ page }) => {
  await probo(page, {}, { ...full, tasks: [task('x', 'DONE')] });
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await expect(step(page)).toContainText('There are no open tasks');
  await expect(step(page)).toContainText('This does not mean');
});
test('the result is chosen, remembered and can be changed', async ({ page }) => {
  await probo(page);
  await page.goto('/start/en/');
  await page.getByRole('button', { name: 'Remember the result' }).click();
  await expect(page.getByRole('alert')).toHaveText('Choose a result to continue.');
  await page.getByLabel('The Act probably does not apply to you').check();
  await page.getByRole('button', { name: 'Remember the result' }).click();
  await expect(step(page)).toHaveAttribute('data-step', 'connect');
  await expect(step(page).locator('h2')).toBeFocused();
  await expect(step(page)).toContainText('are sent to Anthropic');
  await expect(step(page)).toContainText('Refuse if the name of the tool begins with delete, remove, revoke, archive or publish');
  await expect(step(page)).toContainText('http://127.0.0.1:4398/api/mcp/v1');
  await page.getByRole('button', { name: 'I have connected Claude' }).click();
  await expect(step(page)).toHaveAttribute('data-step', 'context');
  await page.reload();
  await expect(step(page)).toHaveAttribute('data-step', 'context');
  expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(['connected', 'result']);
  await page.getByRole('button', { name: 'Copy the message' }).click();
  await expect(page.getByRole('status')).toHaveText('Copied.');
  const basics = await clipboard(page);
  expect(basics).toContain('The Act probably does not apply to you');
  expect(basics).toContain('The ten basic measures');
  expect(basics.match(/^- /gm)!.length).toBe(8 + 10);
  await page.getByRole('button', { name: 'Change the result of the check' }).click();
  await expect(step(page)).toHaveAttribute('data-step', 'result');
});
test('the message carries the result and the duties by name', async ({ page }) => {
  await probo(page, {}, { framework: EN, duties: [0] });
  await remember(page, 'essential', true);
  await page.goto('/start/en/');
  await page.getByRole('button', { name: 'Copy the message' }).click();
  await expect(page.getByRole('status')).toHaveText('Copied.');
  expect(await clipboard(page)).toContain('The Act likely applies to you as an essential entity');
  expect(await clipboard(page)).toContain(EN);
});
test('the message names the duties as they are in Probo, also in the other language', async ({ page }) => {
  await probo(page, {}, { framework: BG, duties: [0] });
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await page.getByRole('button', { name: 'Copy the message' }).click();
  await expect(page.getByRole('status')).toHaveText('Copied.');
  expect(await clipboard(page)).toContain(BG);
  expect(await clipboard(page)).not.toContain(EN);
});
test('on a phone the answer to a copy is seen without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await probo(page, {}, { framework: EN, duties: [0] });
  await remember(page, 'important', true);
  await page.goto('/start/en/');
  await page.getByRole('button', { name: 'Copy the message' }).click();
  await expect(page.getByRole('status')).toHaveText('Copied.');
  await expect(page.getByRole('status')).toBeInViewport({ ratio: 1 });
});
test('the link to the connectors is apart from the sentence before it', async ({ page }) => {
  await probo(page, {}, { framework: EN, duties: [0] });
  await remember(page, 'important');
  await page.goto('/start/en/');
  await expect(step(page).locator('li').nth(1)).toHaveText(/connector\.\s+Connectors in Claude/);
});
test('when copying is refused the text is shown and selected', async ({ page }) => {
  await probo(page, {}, full);
  await remember(page, 'important', true);
  await page.addInitScript(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); });
  await page.goto('/start/en/');
  await page.getByRole('button', { name: 'Copy a question for Claude' }).click();
  const box = page.getByRole('textbox', { name: 'Text to copy' });
  await expect(box).toBeFocused();
  expect(await box.evaluate((t: HTMLTextAreaElement) => t.value.slice(t.selectionStart, t.selectionEnd))).toMatch(/^What is done in Probo/);
});

test.describe('the duties button', () => {
  test('adds the duties once, also after a double press', async ({ page }) => {
    const s = await probo(page);
    await remember(page, 'important');
    await page.goto('/start/');
    await expect(step(page)).toContainText('26 задължения');
    await page.getByRole('button', { name: 'Добавете задълженията' }).dblclick();
    await expect(step(page)).toHaveAttribute('data-step', 'connect');
    expect(s.imports).toHaveLength(1);
    expect(s.imports[0]).toContain('org-1');
  });
  test('adds nothing when they are already there, added from another window', async ({ page }) => {
    const s = await probo(page);
    await remember(page, 'important');
    await page.goto('/start/en/');
    await expect(step(page)).toHaveAttribute('data-step', 'duties');
    Object.assign(s.data['org-1']!, { framework: BG, duties: [0] });
    await page.getByRole('button', { name: 'Add the duties' }).click();
    await expect(step(page)).toHaveAttribute('data-step', 'connect');
    expect(s.imports).toHaveLength(0);
  });
  test('two people pressing at the same moment is not an error', async ({ page }) => {
    await probo(page, { importedByOther: true });
    await remember(page, 'important');
    await page.goto('/start/en/');
    await page.getByRole('button', { name: 'Add the duties' }).click();
    await expect(step(page)).toHaveAttribute('data-step', 'connect');
    await expect(figure(page, 'duties')).toHaveText('2');
  });
  test('says when it failed and works again', async ({ page }) => {
    const s = await probo(page, { importFails: true });
    await remember(page, 'important');
    await page.goto('/start/en/');
    await page.getByRole('button', { name: 'Add the duties' }).click();
    await expect(page.getByRole('alert')).toContainText('The duties were not added');
    await expect(page.getByRole('link', { name: 'Download the file' })).toHaveAttribute('href', '/start/duties/en.json');
    s.importFails = false;
    await page.getByRole('button', { name: 'Add the duties' }).click();
    await expect(step(page)).toHaveAttribute('data-step', 'connect');
  });
  test('uses the same file as the website', async ({ request }) => {
    for (const lang of ['bg', 'en'])
      expect(await (await request.get(`/start/duties/${lang}.json`)).text()).toBe(readFileSync(`dist/export/probo-zks-${lang}.json`, 'utf8'));
  });
});
