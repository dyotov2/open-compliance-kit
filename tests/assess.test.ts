import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import YAML from 'yaml';
import { type Answers, activities, assess, possibleSizes } from '../src/lib/assess';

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
  ['private company with public e-services', { activities: ['none'], electronicPublicServices: 'yes' }, 'possible', []],
  ['private school with critical research', { activities: ['none'], criticalResearch: 'yes' }, 'outside-kit', []],
  ['medium restaurant chain', { activities: ['food-retail'], staff: '50to249' }, 'possible', ['scope-unclear']],
  ['small restaurant', { activities: ['food-retail'] }, 'not-covered', ['authority-can-designate']],
  ['medium plastics maker', { activities: ['chemical-articles'], staff: '50to249' }, 'possible', ['scope-unclear']],
  ['medium food producer with shops', { activities: ['food', 'food-retail'], staff: '50to249' }, 'important', []],
  ['registrar that is a sole cloud provider', { activities: ['domain-registration', 'cloud'], soleProvider: 'yes' }, 'possible', ['domain-duties', 'eu-2024-2690']],
  ['small registrar with cloud', { activities: ['domain-registration', 'cloud'] }, 'limited', ['authority-can-designate', 'eu-2024-2690']],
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

const options: { [K in keyof Answers]?: Answers[K][] } = {
  activities: activities.map((a) => [a.id]),
  staff: ['lt50', '50to249', 'ge250'],
  turnover: ['le10', 'le50', 'gt50'],
  assets: ['le10', 'le43', 'gt43'],
  sameSizeLastYear: ['yes', 'no'],
  groupLinks: ['yes', 'no'],
  designated: ['no', 'essential', 'important', 'former-operator', 'critical', 'unclear'],
  electronicPublicServices: ['yes', 'no'],
  criticalResearch: ['yes', 'no'],
  soleProvider: ['yes', 'no'],
  safetyImpact: ['yes', 'no'],
  jurisdiction: ['yes', 'no'],
};
const unknownFor = (k: keyof Answers) => (k === 'activities' ? ['unknown'] : 'unknown');

test('all answers unknown gives possible and says what to find out', () => {
  const all = Object.fromEntries(
    (Object.keys(options) as (keyof Answers)[]).map((k) => [k, unknownFor(k)]),
  );
  const r = assess({ ...base, ...all } as Answers);
  expect(r.main).toBe('possible');
  expect(r.findOut).toContain('staff');
  expect(r.findOut).toContain('activities');
  expect(r.findOut).toContain('jurisdiction');
});

test('an unknown answer never hides a covered outcome', () => {
  const starts = [base, { ...base, activities: ['none'] }, { ...base, turnover: 'le50' }] as Answers[];
  for (const start of starts)
    for (const key of Object.keys(options) as (keyof Answers)[]) {
      const covered = options[key]!.some(
        (v) => assess({ ...start, [key]: v } as Answers).main !== 'not-covered',
      );
      const r = assess({ ...start, [key]: unknownFor(key) } as Answers);
      if (covered) {
        expect(r.main, key).not.toBe('not-covered');
        expect(r.findOut, key).toContain(key);
      }
    }
});

test('a possible result always says what to find out', () => {
  for (const change of [{ soleProvider: 'yes' }, { safetyImpact: 'yes' }, { electronicPublicServices: 'yes' }] as Partial<Answers>[])
    expect(assess({ ...base, ...change }).findOut).toEqual(Object.keys(change));
});

test('only answers that matter are listed to find out', () => {
  expect(assess(base).findOut).toEqual([]);
  expect(assess({ ...base, assets: 'unknown' }).findOut).toEqual([]);
  expect(assess({ ...base, staff: 'unknown' }).findOut).toEqual(['staff']);
});

test('unknown figures return every size they could mean', () => {
  expect(possibleSizes(base)).toEqual(['below']);
  expect(possibleSizes({ ...base, staff: 'unknown' })).toEqual(['below', 'medium', 'above']);
  expect(possibleSizes({ ...base, staff: '50to249', groupLinks: 'yes' })).toEqual(['medium', 'above']);
});

test('several activities are judged by the strictest one', () => {
  expect(assess({ ...base, activities: ['food', 'dns'] }).main).toBe('essential');
  expect(assess({ ...base, activities: ['domain-registration', 'cloud'], staff: '50to249' }).main).toBe('important');
});

test('each result names the articles behind it', () => {
  expect(assess(base).articles).toContain('4-2');
  expect(assess({ ...base, activities: ['dns'] }).articles).toContain('4a-1-2');
  expect(assess({ ...base, staff: '50to249' }).articles).toContain('4a-2');
});

test('activities cover 10 Annex I and 7 Annex II sectors in both languages', () => {
  const list = YAML.parse(readFileSync('src/data/activities.yaml', 'utf8'));
  const sectors = (n: number) => new Set(list.filter((a: any) => a.annex === n).map((a: any) => a.sector.bg)).size;
  expect(sectors(1)).toBe(10);
  expect(sectors(2)).toBe(7);
  for (const a of list) expect(a.label.bg && a.label.en && a.sector.bg && a.sector.en, a.id).toBeTruthy();
  expect(new Set(list.map((a: any) => a.id)).size).toBe(list.length);
});
