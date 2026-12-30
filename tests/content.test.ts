import { firstSentence } from '../src/lib/i18n';
import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import YAML from 'yaml';
import copy from '../src/data/copy.yaml';
import penalties from '../src/data/penalties.yaml';
import { type Duty, basicSchema, dutySchema } from '../src/lib/schema';

const load = (dir: string) =>
  readdirSync(`src/content/${dir}`).map((f) => {
    const data = YAML.parse(readFileSync(`src/content/${dir}/${f}`, 'utf8'));
    expect(`${data.id}.yaml`).toBe(f);
    return data;
  });
const duties: Duty[] = load('duties').map((d) => dutySchema.parse(d));

test('has exactly the 26 duty ids', () => {
  expect(duties.map((d) => d.id).sort()).toEqual(
    ['21-1', '21-2', '22-1', ...Array.from({ length: 11 }, (_, i) => `22-2-${i + 1}`), '22-3', '22-4',
      '23-5-1', '23-5-2', '23-5-3', '23-5-4', '23-5-5', '23-2', '6-2', '6-3', '27g-4', '27v'].sort(),
  );
  expect(new Set(duties.map((d) => d.order)).size).toBe(26);
});
test('every duty has at least two evidence examples in each language', () => {
  for (const d of duties) for (const l of ['bg', 'en'] as const) expect(d.evidence[l].length, d.id).toBeGreaterThan(1);
});
test('texts stay short enough for a busy reader', () => {
  for (const d of duties)
    for (const l of ['bg', 'en'] as const) {
      expect(d.meaning[l].split(/\s+/).length, d.id).toBeLessThanOrEqual(80);
      expect(d.lowCost[l].split(/\s+/).length, d.id).toBeLessThanOrEqual(90);
    }
});
test('23-5-2 gives 72 hours and the 24 hour trust service limit', () => {
  const m = duties.find((d) => d.id === '23-5-2')!.meaning;
  for (const l of ['bg', 'en'] as const) {
    expect(m[l]).toContain('72');
    expect(m[l]).toContain('24');
  }
});
test('duties limited to some providers say so', () => {
  const to = (id: string) => duties.find((d) => d.id === id)!.appliesTo;
  expect(to('6-2')).toEqual(['digital', 'domain']);
  expect(to('6-3')).toEqual(['all', 'domain']);
  expect(to('27v')).toEqual(['domain']);
});
test('suggestions never claim that the whole law asks for nothing more', () => {
  for (const d of duties.filter((x) => x.id.startsWith('22-'))) {
    expect(d.lowCost.bg, d.id).not.toMatch(/не изисквания на закона|законът не/i);
    expect(d.lowCost.en, d.id).not.toMatch(/legal requirement|the law does not|required by law/i);
  }
});
test('English texts explain the Cyrillic name of the response team once', () => {
  for (const d of duties.filter((x) => x.id.startsWith('23-5-')))
    for (const text of [d.meaning.en, d.lowCost.en, ...d.evidence.en]) {
      expect(text.split('СЕРИКС').length, d.id).toBeLessThanOrEqual(2);
      if (text.includes('СЕРИКС')) expect(text, d.id).toContain('incident response team for your sector (СЕРИКС in Bulgarian)');
    }
});
test('a page description is one short sentence', () => {
  for (const d of duties)
    for (const l of ['bg', 'en'] as const) {
      const s = firstSentence(d.meaning[l]);
      expect(s.length, `${d.id} ${s}`).toBeLessThanOrEqual(260);
      expect(s, d.id).toMatch(/[.?]$/);
      expect(d.meaning[l].startsWith(s), d.id).toBe(true);
    }
});
test('penalties match the Act', () => {
  const p = (id: string) => {
    const { min, max, turnoverPercent } = penalties.find((x: any) => x.id === id);
    return [min, max, turnoverPercent];
  };
  expect(p('essential')).toEqual([25000, 10000000, 2]);
  expect(p('important')).toEqual([12500, 7000000, 1.4]);
  expect(p('managers')).toEqual([500, 5000, null]);
  expect(p('measure')).toEqual([2500, 12000, null]);
  expect(p('measure-repeat')).toEqual([5000, 25000, null]);
});
test('basics are valid and never worded as a legal duty', () => {
  const basics = load('basics').map((b) => basicSchema.parse(b));
  expect(basics).toHaveLength(10);
  for (const b of basics) expect(b.action.bg + b.action.en).not.toMatch(/длъжни сте|законът изисква|the law requires/i);
});
test('page copy exists in both languages and follows the copy rules', () => {
  const walk = (n: any, path: string) => {
    if (n && typeof n === 'object' && ('bg' in n || 'en' in n)) {
      expect(typeof n.bg, path).toBe(typeof n.en);
      for (const s of [n.bg, n.en].flat()) {
        expect(s, path).toBeTruthy();
        expect(s, path).not.toMatch(/[—–!]/);
      }
    } else Object.entries(n).forEach(([k, v]) => walk(v, `${path}.${k}`));
  };
  walk({ copy, penalties: penalties.map(({ article, who, breach, note }: any) => ({ article, who, breach, note })) }, '');
});
