import { expect, test } from 'vitest';
import questions from '../src/data/questions.yaml';
import { type Answers, activities, assess } from '../src/lib/assess';
import { complete, jurisdictionWording, visibleQuestions } from '../src/lib/flow';

const food: Partial<Answers> = {
  kind: 'company', activities: ['food'], jurisdiction: 'yes', designated: 'no', staff: 'lt50',
  turnover: 'le10', assets: 'le10', sameSizeLastYear: 'yes', groupLinks: 'no',
  electronicPublicServices: 'no', criticalResearch: 'no', soleProvider: 'yes', safetyImpact: 'no',
};

test('public body sees one question', () => {
  expect(visibleQuestions({ kind: 'public-body' })).toEqual(['kind']);
  expect(assess(complete({ kind: 'court' })).main).toBe('outside-kit');
});

test('a listed company gets all questions in order', () => {
  expect(visibleQuestions(food)).toEqual([
    'kind', 'activities', 'jurisdiction', 'designated', 'staff', 'turnover', 'assets', 'sameSizeLastYear',
    'groupLinks', 'electronicPublicServices', 'criticalResearch', 'soleProvider', 'safetyImpact',
  ]);
});

test('unlisted company is not asked about sole provider', () => {
  for (const id of ['none', 'domain-registration', 'other-financial'])
    expect(visibleQuestions({ ...food, activities: [id] })).not.toContain('soleProvider');
  expect(visibleQuestions({ ...food, activities: ['unknown'] })).toContain('soleProvider');
});

test('changing activity from food to none removes the earlier sole provider answer', () => {
  expect(assess(complete(food)).main).toBe('possible');
  const changed = complete({ ...food, activities: ['none'] });
  expect(changed.soleProvider).toBe('no');
  expect(assess(changed).main).toBe('not-covered');
});

test('switching to a public body drops the hidden company answers', () => {
  const r = assess(complete({ ...food, kind: 'public-body', designated: 'essential', jurisdiction: 'no' }));
  expect(r).toMatchObject({ main: 'outside-kit', flags: [], findOut: [] });
});

test('the jurisdiction question matches the activity', () => {
  expect(jurisdictionWording(['food'])).toBe('default');
  expect(jurisdictionWording(['telecom-services'])).toBe('telecom');
  expect(jurisdictionWording(['telecom-services', 'cloud'])).toBe('digital');
  for (const id of ['dns', 'tld', 'domain-registration', 'marketplace'])
    expect(jurisdictionWording([id])).toBe('digital');
});

test('every question and option has both languages and follows the copy rules', () => {
  const texts: any[] = [];
  const walk = (node: any) => {
    if ('bg' in node || 'en' in node) texts.push(node);
    else Object.values(node).forEach(walk);
  };
  walk(questions);
  activities.forEach((a) => texts.push(a.label, a.sector));
  expect(texts.length).toBeGreaterThan(90);
  for (const t of texts)
    for (const s of [t.bg, t.en]) {
      expect(s, JSON.stringify(t)).toBeTruthy();
      expect(s).not.toMatch(/[—–!]/);
    }
  expect(Object.keys(questions).sort()).toEqual([...visibleQuestions(food)].sort());
});
