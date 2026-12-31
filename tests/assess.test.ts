import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import YAML from 'yaml';
import { type Answers, activities, assess, values } from '../src/lib/assess';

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
  ['private school with critical research, established elsewhere', { activities: ['none'], criticalResearch: 'yes', jurisdiction: 'no' }, 'possible', ['other-country']],
  ['medium restaurant chain', { activities: ['food-retail'], staff: '50to249' }, 'possible', ['scope-unclear']],
  ['small restaurant', { activities: ['food-retail'] }, 'not-covered', ['authority-can-designate']],
  ['medium food haulier', { activities: ['food-chain'], staff: '50to249' }, 'possible', ['scope-unclear']],
  ['tiny network operator', { activities: ['telecom-networks'] }, 'important', ['second-ordinance']],
  ['tiny trust provider', { activities: ['trust-other'] }, 'important', ['eu-2024-2690', 'second-ordinance']],
  ['tiny top-level registry', { activities: ['tld'] }, 'essential', ['eu-2024-2690']],
  ['critical entity outside the annexes', { activities: ['none'], designated: 'critical' }, 'essential', []],
  ['named essential', { designated: 'essential' }, 'essential', []],
  ['named important', { designated: 'important' }, 'important', []],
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
  // A letter from a Bulgarian authority counts for more than a doubt about the country.
  ['named essential, country unknown', { designated: 'essential', jurisdiction: 'unknown' }, 'essential', ['other-country']],
  ['named important, country unknown', { designated: 'important', jurisdiction: 'unknown' }, 'important', ['other-country']],
  ['critical entity, country unknown', { designated: 'critical', jurisdiction: 'unknown' }, 'essential', ['other-country']],
  ['former operator, country unknown', { designated: 'former-operator', jurisdiction: 'unknown' }, 'essential', ['other-country']],
  ['letter with unclear category, country unknown', { designated: 'unclear', jurisdiction: 'unknown' }, 'important', ['maybe-essential', 'other-country']],
  ['named essential, established elsewhere', { designated: 'essential', jurisdiction: 'no' }, 'possible', ['other-country']],
  ['no letter, country unknown', { staff: '50to249', jurisdiction: 'unknown' }, 'possible', ['other-country']],
  ['not sure about a letter, country unknown', { staff: '50to249', designated: 'unknown', jurisdiction: 'unknown' }, 'possible', ['other-country']],
  ['municipality', { kind: 'public-body', jurisdiction: 'yes' }, 'outside-kit', []],
  ['municipality without an answer about the country', { kind: 'public-body', jurisdiction: 'unknown' }, 'outside-kit', []],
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

test('a named company that does not know its country is told to find out', () => {
  expect(assess({ ...base, designated: 'essential', jurisdiction: 'unknown' }).findOut).toEqual(['jurisdiction']);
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

test('unknown figures count as every size they could mean', () => {
  const hospital = { ...base, activities: ['healthcare'] };
  expect(assess(hospital).articles).toEqual(['4-2']);
  expect(assess({ ...hospital, staff: 'unknown' }).articles.sort()).toEqual(['4-2', '4a-1-1', '4a-2']);
  expect(assess({ ...hospital, staff: 'unknown' }).main).toBe('possible');
  expect(assess({ ...hospital, staff: '50to249', groupLinks: 'yes' }).main).toBe('important');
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

test('every activity keeps its annex and its rule', () => {
  const ids = (annex: number | null, group: string) =>
    activities.filter((a) => a.annex === annex && a.group === group).map((a) => a.id);
  expect({
    1: ids(1, 'other'), 2: ids(2, 'other'), unclear: ids(2, 'unclear'), financial: ids(1, 'financial'),
    digital: [...ids(1, 'digital'), ...ids(2, 'digital')], telecom: ids(1, 'telecom'), postal: ids(2, 'postal'),
    dns: ids(1, 'dns'), tld: ids(1, 'tld'), qualified: ids(1, 'trust-qualified'), trust: ids(1, 'trust-other'),
    domains: ids(null, 'domain-registration'), unlisted: ids(null, 'financial'),
  }).toEqual({
    1: ['electricity', 'charging-points', 'district-heating', 'oil', 'gas', 'hydrogen', 'air-transport', 'rail-transport',
      'water-transport', 'road-transport', 'healthcare', 'pharma', 'critical-devices', 'drinking-water', 'waste-water',
      'internet-exchange', 'space'],
    2: ['waste', 'chemicals', 'food', 'medical-devices', 'electronics', 'electrical', 'machinery', 'vehicles',
      'other-transport-equipment', 'research'],
    unclear: ['chemical-articles', 'food-retail', 'food-chain'], financial: ['banking', 'financial-markets'],
    digital: ['cloud', 'data-centre', 'content-delivery', 'managed-services', 'managed-security', 'marketplace', 'search', 'social'],
    telecom: ['telecom-networks', 'telecom-services'], postal: ['postal'], dns: ['dns'], tld: ['tld'],
    qualified: ['trust-qualified'], trust: ['trust-other'], domains: ['domain-registration'], unlisted: ['other-financial'],
  });
});

test('the answers on the page are the ones the rules know, with the right labels', () => {
  const q = YAML.parse(readFileSync('src/data/questions.yaml', 'utf8'));
  for (const [key, allowed] of Object.entries({ ...values, jurisdiction: ['yes', 'no'] }))
    expect(Object.keys(q[key].options).sort(), key).toEqual([...allowed].sort());
  for (const key of Object.keys(q))
    for (const [value, text] of Object.entries<any>(q[key].options ?? {})) {
      if (value === 'yes') expect(text, key).toEqual({ bg: 'Да', en: 'Yes' });
      if (value === 'no') expect(text, key).toEqual({ bg: 'Не', en: 'No' });
    }
  const start = (v: string) => q.designated.options[v].en;
  expect(['essential', 'important', 'critical'].map(start)).toEqual(
    ['Yes, as an essential entity', 'Yes, as an important entity', 'Yes, as a critical entity']);
  expect(['lt50', '50to249', 'ge250'].map((v) => q.staff.options[v].en)).toEqual(['Fewer than 50', '50 to 249', '250 or more']);
});
