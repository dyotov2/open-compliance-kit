# Open Compliance Kit Release 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A free static website that tells a Bulgarian company whether the Cybersecurity Act probably applies to it, and gives covered companies every duty in plain Bulgarian and English.

**Architecture:** Legal content and questions live in YAML files. A pure TypeScript function turns answers into a result. Astro renders pages and export files from the same YAML at build time, and the questionnaire runs entirely in the browser.

**Tech Stack:** Astro 7, TypeScript (the version Astro's own template installs), Zod through `astro/zod`, Vitest 5, Playwright with axe, Node 24 or 26.

**Spec:** `docs/superpowers/specs/2026-12-23-open-compliance-kit-design.md`

## Global Constraints

- Answers stay in the browser. No accounts, cookies, analytics, browser storage, answers in URLs, or requests to other origins. Fonts are self-hosted and include Cyrillic.
- Bulgarian is the default language at `/`. English is at `/en/`. Every text exists in both.
- Every result and duty shows its article number. Results say "likely", "possibly" or "probably", never a certainty.
- Copy has no em or en dashes and no exclamation marks. It is written fresh from the legal texts, never copied from Comp AI, CISO Assistant or ISO standards. ISO 27001 references are control numbers only.
- No enquiry form and no link to certification sales. Calibre appears only on the About page.
- No sector authority is named, because the list was not found.
- The site stays a draft until the legal review is recorded. Nothing is deployed or pushed without Dimitar's explicit go-ahead.
- Content licence CC BY 4.0, code licence MIT.

## Review Focus

- A company in a group answers with only its own small figures. It must not be told "probably not covered". Pinned in Task 2.
- A company answers "I don't know" to everything. It gets "possibly covered" and a list of what to find out, not an error. Pinned in Task 2.
- Someone opens the site a year after the last build. The out-of-date warning still appears. Pinned in Task 6.
- A Bulgarian user opens the spreadsheet in Excel. Cyrillic and columns display correctly. Pinned in Task 5.
- Someone goes back and changes an earlier answer that hid later questions. The hidden answers no longer affect the result. Pinned in Task 4.

## File Structure

| Path | Responsibility |
|---|---|
| `src/config/site.ts` | Name, author, status, review dates, legal edition |
| `src/content/duties/*.yaml` | One duty per file |
| `src/content/basics/*.yaml` | One supplier basic per file |
| `src/data/activities.yaml`, `src/data/questions.yaml` | Annex activities and questionnaire text |
| `src/lib/assess.ts` | Size test and decision rules, no page code |
| `src/lib/flow.ts` | Which questions to show, and removal of hidden answers |
| `src/lib/exports.ts` | Probo JSON and CSV |
| `src/lib/freshness.ts` | Out-of-date test |
| `src/lib/i18n.ts` | Interface text and links between languages |
| `src/styles/tokens.css` | All colours, fonts and spacing |
| `src/pages/`, `src/pages/en/`, `src/components/` | Pages and shared parts |
| `scripts/check-release.ts` | Blocks launch until every condition is met |

---

### Task 1: Project base and content rules

**Files:** Create `package.json`, `astro.config.mjs`, `src/config/site.ts`, `src/content.config.ts`, `src/lib/schema.ts`, `.github/workflows/ci.yml`, `LICENSE`, `LICENSE-CONTENT`, `README.md`. Test: `tests/schema.test.ts`

**Interfaces.** **Produces:**

```ts
// src/lib/schema.ts
export type Lang = 'bg' | 'en';
export const dutySchema; // Zod
export interface Duty {
  id: string;               // e.g. "22-2-3"
  order: number;
  article: { bg: string; en: string };   // "чл. 22, ал. 2, т. 3", "Art. 22(2)(3)"
  appliesTo: ('all' | 'digital' | 'domain')[];
  edition: string;          // "ДВ 55/2026"
  reviewed: string;         // ISO date
  approved: boolean;        // true only after Dimitar approves the entry
  iso27001: string[];
  title: Text; meaning: Text; lowCost: Text; evidence: { bg: string[]; en: string[] };
}
export interface Text { bg: string; en: string }
// src/config/site.ts
export const site: { name: Text; author: string; status: 'draft' | 'public';
  legalReview: { reviewer: string; date: string; ordinanceApplies: boolean } | null;
  edition: string; lastReview: string };
```

- [ ] **Step 1:** Run `git init -b main`, create the Astro project from the minimal template with strict TypeScript, and add Vitest. Set `i18n` to `defaultLocale: 'bg'`, `locales: ['bg','en']`, `prefixDefaultLocale: false`. Set the site name to "Open Compliance Kit" in both languages, author "Dimitar Yotov", status `draft`, `legalReview: null`, edition "ДВ 55/2026", last review "2026-12-23".
- [ ] **Step 2: Write failing tests** `accepts a complete duty`, `rejects a duty with missing English text`, `rejects an em or en dash or an exclamation mark in any text`, `rejects a combined title and description over 5000 characters`, `rejects an iso27001 value that is not a control number` (accept `A.5.24`, reject `A.5.24 Incident planning`).
- [ ] **Step 3:** Run `npx vitest run tests/schema.test.ts`. Expected: FAIL, schema not defined.
- [ ] **Step 4:** Implement `dutySchema`, and a `basics` schema with `id`, `order`, `article`, `title`, `action`. Register both collections with the `glob()` loader.
- [ ] **Step 5:** Run the tests and `npm run build`. Expected: both pass. CI runs the same two commands and does not deploy.
- [ ] **Step 6:** Commit `feat: project base and content schema`.

### Task 2: Decision rules

**Files:** Create `src/lib/assess.ts`, `src/data/activities.yaml`. Test: `tests/assess.test.ts`

**Interfaces.** **Produces:**

```ts
export type Tri = 'yes' | 'no' | 'unknown';
export type Size = 'below' | 'medium' | 'above';
export interface Answers {
  kind: 'company' | 'public-body' | 'court';
  activities: string[];      // ids from activities.yaml, or ['none'], or ['unknown']
  staff: 'lt50' | '50to249' | 'ge250' | 'unknown';
  turnover: 'le10' | 'le50' | 'gt50' | 'unknown';   // million euro
  assets: 'le10' | 'le43' | 'gt43' | 'unknown';     // million euro
  sameSizeLastYear: Tri;
  groupLinks: Tri;           // partner or linked companies
  designated: 'no' | 'essential' | 'important' | 'former-operator' | 'critical' | 'unclear' | 'unknown';
  electronicPublicServices: Tri;
  criticalResearch: Tri;     // educational institutions only
  soleProvider: Tri;
  safetyImpact: Tri;
  jurisdiction: Tri;
}
export type Main = 'outside-kit' | 'essential' | 'important' | 'limited' | 'possible' | 'not-covered';
export type Flag = 'maybe-essential' | 'dora' | 'other-country' | 'eu-2024-2690'
  | 'second-ordinance' | 'authority-can-designate';
export interface Result { main: Main; flags: Flag[]; articles: string[]; findOut: (keyof Answers)[] }
export function possibleSizes(a: Answers): Size[];
export function assess(a: Answers): Result;
```

Each activity has `id`, `annex` (1, 2 or null), `sector`, `label: Text`, and `group`, one of `telecom`, `trust-qualified`, `trust-other`, `tld`, `dns`, `digital`, `domain-registration`, `postal`, `financial`, `other`. Cover every row of Annexes I and II of the Act. Cloud, data centre, content delivery, managed service, managed security, marketplace, search and social network providers are `digital`. Add two unlisted activities: domain registration services, and other financial companies (insurers, payment and investment firms) with group `financial`.

**Size rule.** `below` is staff under 50 and (turnover or assets at most 10 million). `above` is 250 staff or more, or (turnover over 50 million and assets over 43 million). Everything else is `medium`. Unknown figures return every size they could mean. `groupLinks` of yes or unknown also adds every larger size. `sameSizeLastYear` of no or unknown returns all three.

**Classification of one fully known case, first match wins.**

1. `kind` is not `company` gives `outside-kit`.
2. `designated` is essential, former-operator or critical gives `essential`.
3. Group `trust-qualified`, `tld` or `dns` gives `essential`.
4. Group `telecom` and not below gives `essential`.
5. Annex 1 and above gives `essential`.
6. `designated` is important, or group `telecom` or `trust-other`, or annex 1 or 2 and not below, gives `important`. `designated: 'unclear'` also gives `important` and adds `maybe-essential`.
7. Group `domain-registration` gives `limited`.
8. `electronicPublicServices` or `criticalResearch` is yes gives `outside-kit`.
9. Annex 1 or 2, and `soleProvider` or `safetyImpact` is yes, gives `possible`.
10. Otherwise `not-covered`.

**Unknown answers.** Replace each unknown with all its possible values, classify every combination and collect the distinct results. An unknown activity means none, one Annex 1 or one Annex 2 activity of group `other`. One distinct result is returned as it is. Only essential and important together gives `important` with `maybe-essential`. Any other mix gives `possible`. `findOut` lists the answers whose value could change the result.

**Afterwards.** If `jurisdiction` is not yes, add `other-country` and change the result to `possible` unless it is `outside-kit`. Add `dora` for group `financial`. Add `eu-2024-2690` for groups `trust-qualified`, `trust-other`, `tld`, `dns` and `digital` unless the result is `not-covered`. Add `second-ordinance` for telecom, trust and postal groups unless `not-covered`. Add `authority-can-designate` when a listed company is `not-covered`.

- [ ] **Step 1: Write failing tests.** Start from this base and change only the fields shown.

```ts
const base: Answers = { kind: 'company', activities: ['food'], staff: 'lt50', turnover: 'le10', assets: 'le10',
  sameSizeLastYear: 'yes', groupLinks: 'no', designated: 'no', electronicPublicServices: 'no',
  criticalResearch: 'no', soleProvider: 'no', safetyImpact: 'no', jurisdiction: 'yes' };

test.each([
  ['small food producer', {}, 'not-covered', ['authority-can-designate']],
  ['food producer with 50 staff', { staff: '50to249' }, 'important', []],
  ['45 staff, turnover over 10m, assets under', { turnover: 'le50' }, 'not-covered', ['authority-can-designate']],
  ['45 staff, both over 10m', { turnover: 'le50', assets: 'le43' }, 'important', []],
  ['large food producer stays important', { staff: 'ge250' }, 'important', []],
  ['medium hospital', { activities: ['healthcare'], staff: '50to249' }, 'important', []],
  ['large hospital', { activities: ['healthcare'], staff: 'ge250' }, 'essential', []],
  ['100 staff, both money limits passed', { activities: ['healthcare'], staff: '50to249', turnover: 'gt50', assets: 'gt43' }, 'essential', []],
  ['100 staff, one money limit passed', { activities: ['healthcare'], staff: '50to249', turnover: 'gt50', assets: 'le43' }, 'important', []],
  ['tiny DNS provider', { activities: ['dns'] }, 'essential', ['eu-2024-2690']],
  ['tiny telecom', { activities: ['telecom-services'] }, 'important', ['second-ordinance']],
  ['medium telecom', { activities: ['telecom-services'], staff: '50to249' }, 'essential', ['second-ordinance']],
  ['tiny qualified trust provider', { activities: ['trust-qualified'] }, 'essential', ['eu-2024-2690', 'second-ordinance']],
  ['small managed IT firm', { activities: ['managed-services'] }, 'not-covered', ['authority-can-designate']],
  ['domain registrar', { activities: ['domain-registration'] }, 'limited', []],
  ['sole provider', { soleProvider: 'yes' }, 'possible', []],
  ['small company with a parent', { groupLinks: 'yes' }, 'possible', []],
  ['size changed last year', { sameSizeLastYear: 'no' }, 'possible', []],
  ['medium hospital with a parent', { activities: ['healthcare'], staff: '50to249', groupLinks: 'yes' }, 'important', ['maybe-essential']],
  ['unlisted company', { activities: ['none'], staff: 'ge250' }, 'not-covered', []],
  ['unlisted, sole provider', { activities: ['none'], soleProvider: 'yes' }, 'not-covered', []],
  ['private body with public e-services', { activities: ['none'], electronicPublicServices: 'yes' }, 'outside-kit', []],
  ['letter, category unclear', { designated: 'unclear' }, 'important', ['maybe-essential']],
  ['former operator', { designated: 'former-operator' }, 'essential', []],
  ['large bank', { activities: ['banking'], staff: 'ge250' }, 'essential', ['dora']],
  ['insurer', { activities: ['other-financial'], staff: 'ge250' }, 'not-covered', ['dora']],
  ['foreign group cloud firm', { activities: ['cloud'], staff: 'ge250', jurisdiction: 'no' }, 'possible', ['other-country', 'eu-2024-2690']],
  ['small food firm, established elsewhere', { jurisdiction: 'no' }, 'possible', ['other-country']],
  ['municipality', { kind: 'public-body', jurisdiction: 'yes' }, 'outside-kit', []],
])('%s', (_n, change, main, flags) => {
  const r = assess({ ...base, ...change } as Answers);
  expect(r.main).toBe(main);
  expect([...r.flags].sort()).toEqual([...flags].sort());
});
```

  Also test `all answers unknown gives possible and a non-empty findOut`. Add a property test that goes through every unknown field of `base` in turn and asserts the result is never `not-covered` when any known value of that field would give a covered result. Test that `activities.yaml` has 10 Annex 1 sectors and 7 Annex 2 sectors.
- [ ] **Step 2:** Run `npx vitest run tests/assess.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement the rules above. `articles` holds the sources that decided the result, using the spec's "How the check decides" table.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: applicability rules`.

### Task 3: Legal content

**Files:** Create 26 files in `src/content/duties/`, about 10 in `src/content/basics/`, `src/data/penalties.yaml`, `docs/legal-sources.md`. Test: `tests/content.test.ts`

**Interfaces.** **Consumes:** `dutySchema` from Task 1. **Produces:** the duty ids below, used by Tasks 5 and 6.

| Ids | Applies to |
|---|---|
| `21-1`, `21-2` (with para. 3), `22-1`, `22-2-1` to `22-2-11`, `22-3`, `22-4`, `23-5-1` to `23-5-5`, `23-2` (with para. 4), `6-3`, `27g-4` | all (`6-3` also `domain`) |
| `6-2` | digital, domain |
| `27v` | domain |

- [ ] **Step 1: Write failing tests** `has exactly the 26 duty ids`, `every duty has at least two evidence examples in each language`, `23-5-2 mentions 72 hours and the 24 hour trust service limit`, `penalties match the Act` (25,000, 10,000,000 and 2%. 12,500, 7,000,000 and 1.4%. 500 to 5,000. 2,500 to 12,000. 5,000 to 25,000).
- [ ] **Step 2:** Run `npx vitest run tests/content.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Read the Act on lex.bg again (`https://lex.bg/bg/laws/ldoc/2137188253`, decoded as windows-1251) and record source, edition and date read in `docs/legal-sources.md`. Do not write from memory or from this plan.
- [ ] **Step 4:** Draft each entry with `approved: false`. `meaning` is at most 80 words for a reader with no security background. `lowCost` gives concrete actions using tools a small company already has or can get free. Item 12 of Art. 22(2) is a note on the list page. Basics are cut down from Art. 22(2), one action each.
- [ ] **Step 5:** Run the tests. Expected: PASS. Commit `feat: draft duties, basics and penalties`.
- [ ] **Step 6:** Give Dimitar the entries in groups of about nine. Set `approved: true` only for those Dimitar approves, and commit after each group.

### Task 4: Questionnaire

**Files:** Create `src/data/questions.yaml`, `src/lib/flow.ts`, `src/components/Check.astro`, `src/pages/proverka.astro`, `src/pages/en/check.astro`. Test: `tests/flow.test.ts`, `e2e/check.spec.ts`

**Interfaces.** **Consumes:** `Answers`, `assess`. **Produces:** `visibleQuestions(a: Partial<Answers>): (keyof Answers)[]` and `complete(a: Partial<Answers>): Answers`, which drops hidden answers and fills them with these neutral values: `no` for the public service, research, sole provider and safety questions, `unknown` for all others.

Question order is kind, activities, jurisdiction, designated, staff, turnover, assets, sameSizeLastYear, groupLinks, then the special cases. A public body or court sees only the first question. `soleProvider` and `safetyImpact` appear only for a listed activity. `criticalResearch` and `electronicPublicServices` always appear for companies. The jurisdiction question asks digital, DNS, top-level domain and domain registration providers about their main EU establishment, telecoms about serving customers in Bulgaria, and everyone else about being established in Bulgaria. The first matching wording in that order is used.

- [ ] **Step 1: Write failing tests** `public body sees one question`, `unlisted company is not asked about sole provider`, `changing activity from food to none removes the earlier sole provider answer`, `every question and option has both languages`.
- [ ] **Step 2:** Run `npx vitest run tests/flow.test.ts`. Expected: FAIL. Implement `flow.ts`, then run again. Expected: PASS.
- [ ] **Step 3:** Build the page as a native form with one question per step, Back and Next buttons, an "I don't know" option on every question except kind, and a `noscript` message linking to the duties. The result shows the main result, flags, articles, what to find out and the next link. Focus moves to each new question heading.
- [ ] **Step 4: Write browser tests** `small food producer reaches probably not covered and the basics page`, `medium hospital reaches likely important and the duties`, `whole check works by keyboard`, `answers leave no trace` (no cookies, empty local and session storage, no query string, no request to another origin).
- [ ] **Step 5:** Run `npx playwright test e2e/check.spec.ts`. Expected: PASS. Commit `feat: applicability check`.

### Task 5: Export files

**Files:** Create `src/lib/exports.ts`, `src/pages/export/[file].ts`. Test: `tests/exports.test.ts`

**Interfaces.** **Consumes:** `Duty`. **Produces:** `toProbo(duties: Duty[], lang: Lang): object`, `toCsv(duties: Duty[], lang: Lang): string`, and the files `probo-zks-bg.json`, `probo-zks-en.json`, `zks-bg.csv`, `zks-en.csv` under `/export/`.

- [ ] **Step 1: Write failing tests** `Probo file has id, name and controls at the top level`, `every control has id, name, description and best_practice false`, `every description is 5000 characters or fewer`, `control ids are the article in the chosen language`, `CSV starts with a byte order mark`, `Bulgarian CSV uses semicolons and English uses commas`, `text containing a quote, separator or line break survives a round trip`.
- [ ] **Step 2:** Run `npx vitest run tests/exports.test.ts`. Expected: FAIL. Implement, then run again. Expected: PASS.
- [ ] **Step 3:** Start a throwaway local Probo from its official `compose.prod.yaml` with every port bound to 127.0.0.1. Import both JSON files on the Frameworks page and confirm 26 controls with readable descriptions. Record the Probo version in `docs/legal-sources.md`. If Probo cannot be started, report that and leave this step unticked.
- [ ] **Step 4:** Commit `feat: Probo and spreadsheet exports`.

### Task 6: Site pages, look and upkeep

**Files:** Create `src/styles/tokens.css`, `src/layouts/Base.astro`, `src/lib/i18n.ts`, `src/lib/freshness.ts`, and these pages.

| Bulgarian | English | Content |
|---|---|---|
| `/` | `/en/` | What this is, who it is for, start the check |
| `/zadalzheniya/` and `/zadalzheniya/[id]/` | `/en/duties/` and `/en/duties/[id]/` | Duties, downloads, Art. 22(2)(12) note |
| `/dostavchici/` | `/en/supplier-basics/` | Supplier basics, printable |
| `/sanktsii/` | `/en/penalties/` | Penalties |
| `/za-proekta/` | `/en/about/` | Author, Calibre mention, impartiality, licences, sources, what is not covered |

Test: `tests/freshness.test.ts`, `e2e/site.spec.ts`

**Interfaces.** **Produces:** `isStale(lastReview: string, today: Date): boolean`, true when more than six calendar months have passed.

- [ ] **Step 1: Write failing tests** `not stale exactly six months later`, `stale one day after that`. Run `npx vitest run tests/freshness.test.ts`, see it fail, implement, see it pass.
- [ ] **Step 2:** Use the frontend-design skill to choose a neutral look, its own and not Calibre's. All values go in `tokens.css`.
- [ ] **Step 3:** Build the pages. The base layout shows the site name, language switch to the same page, legal edition, last review date, a "general information, not legal advice" line and the ordinance notice. The freshness test runs in the visitor's browser, so the warning appears without a new build. While `site.status` is `draft`, every page has a draft banner and `noindex`. The About page says using the kit gives no advantage in any certification.
- [ ] **Step 4: Write browser tests** `every page has its counterpart in the other language`, `stale warning appears when the browser clock is a year ahead`, `draft banner and noindex on every page`, `Calibre appears only on About`, `no serious axe problems on any page`, `no sideways scrolling at 360 px`, `printed duties page shows every duty and hides navigation`.
- [ ] **Step 5:** Run `npx playwright test`. Expected: PASS. Commit `feat: site pages and freshness warning`.

### Task 7: Launch gate

**Files:** Create `scripts/check-release.ts`, `docs/launch-checklist.md`, `docs/for-the-legal-reviewer.md`, `docs/monthly-check.md`. Test: `tests/release.test.ts`

**Interfaces.** **Consumes:** `site`, `Duty`. **Produces:** `releaseProblems(s: typeof site, duties: Duty[]): string[]` and `npm run check:release`, which exits 1 and prints the problems if there are any.

- [ ] **Step 1: Write failing tests** that it reports `an unapproved duty`, `no legal review`, `the working name still in use`, `a last review over six months old`, and `the ordinance applies but no duty id starts with "ord-"`. It returns an empty list when all are resolved.
- [ ] **Step 2:** Run `npx vitest run tests/release.test.ts`. Expected: FAIL. Implement, then run again. Expected: PASS. CI runs `check:release` only when `site.status` is `public`.
- [ ] **Step 3:** Write the reviewer document in Bulgarian. It holds the rules in plain words and these questions. Is the lower size limit read correctly from Art. 3(2) of the SME Act? Who is bound by the 2019 ordinance today? Have the updated ordinance, the second ordinance, the method and the authority list been published? Are the three plain questions for small listed companies safe? Is the Art. 4(6) to (8) wording right?
- [ ] **Step 4:** Write the launch checklist (final name, legal review, three testers from small companies, Probo import, hosting choice, Dimitar's go-ahead) and the monthly State Gazette check.
- [ ] **Step 5:** Run `npm run check:release`. Expected: exit 1, listing the missing legal review and the working name. Commit `feat: launch gate and review pack`.

### Task 8: Ordinance duties, only if the reviewer says they apply

**Files:** Create `src/content/duties/ord-*.yaml`. Modify `tests/content.test.ts`

- [ ] **Step 1:** Do not start until `site.legalReview.ordinanceApplies` is true. Read the edition in force on that day, because the 2019 text may have been replaced.
- [ ] **Step 2:** Add a failing test with the exact ordinance article ids the reviewer confirmed. For the 2019 text these are `ord-3` to `ord-35`.
- [ ] **Step 3:** Draft, test, get Dimitar's approval and commit as in Task 3. Change the ordinance notice in the base layout to match.

### Task 9: One-click deployment (added on 23 December 2026)

**Files:** Create `deploy/probo/`, `deploy/site/`, `deploy/test/`, `deploy/railway-template.md`, `deploy/README.md`, `deploy/README.bg.md`

- [ ] **Step 1:** Wrap a pinned Probo image. Take one `DATABASE_URL`, create the signing key once and keep it on the volume, set the sign-in address, and stop with a plain message on a missing address, port 6543 or a public database without TLS.
- [ ] **Step 2:** Prove it locally with `deploy/test/test.sh` against Railway's Postgres 18 image. Record what happens on Supabase's Postgres 17 image.
- [ ] **Step 3:** Import both real framework files into that Probo and confirm 26 controls in each.
- [ ] **Step 4:** Needs Dimitar's go-ahead. Push to GitHub, publish the Railway template, test with a new account, then set `deployUrl` and `repoUrl`.
