import { expect, test } from 'vitest';
import { type Site, site } from '../src/config/site';
import { releaseProblems } from '../src/lib/release';
import type { Duty } from '../src/lib/schema';

const today = new Date(2027, 0, 10);
const ready: Site = {
  ...site, name: { bg: 'Име', en: 'Name' }, lastReview: '2026-12-23',
  legalReview: { reviewer: 'A. Lawyer', date: '2027-01-05', ordinanceApplies: false },
};
const duty = { id: '21-1', approved: true } as Duty;
const problems = (s: Partial<Site>, d: Duty[] = [duty]) => releaseProblems({ ...ready, ...s }, d, today).join(' ');

test('nothing to report when all is resolved', () => expect(releaseProblems(ready, [duty], today)).toEqual([]));
test('reports an unapproved duty', () => expect(problems({}, [{ ...duty, approved: false }])).toContain('21-1'));
test('reports a missing legal review', () => expect(problems({ legalReview: null })).toMatch(/legal review/i));
test('reports the working name', () => expect(problems({ name: site.name })).toMatch(/name/i));
test('reports an old review', () => expect(problems({ lastReview: '2026-06-01' })).toMatch(/six months/i));
test('reports missing ordinance duties', () => {
  const legalReview = { ...ready.legalReview!, ordinanceApplies: true };
  expect(problems({ legalReview })).toMatch(/ordinance/i);
  expect(problems({ legalReview }, [duty, { id: 'ord-3', approved: true } as Duty])).toBe('');
});
