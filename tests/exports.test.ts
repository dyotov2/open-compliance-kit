import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import YAML from 'yaml';
import { toCsv, toProbo } from '../src/lib/exports';
import { type Duty, dutySchema } from '../src/lib/schema';

const duties: Duty[] = readdirSync('src/content/duties').map((f) =>
  dutySchema.parse(YAML.parse(readFileSync(`src/content/duties/${f}`, 'utf8'))),
);

function parseCsv(text: string, sep: string): string[][] {
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { rows.at(-1)!.push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1)!.push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  return rows.slice(0, -1);
}

test.each(['bg', 'en'] as const)('Probo file in %s has the import shape', (lang) => {
  const f = toProbo(duties, lang);
  expect(Object.keys(f)).toEqual(expect.arrayContaining(['id', 'name', 'controls']));
  expect(f.controls).toHaveLength(26);
  expect(new Set(f.controls.map((c) => c.id)).size).toBe(26);
  for (const c of f.controls) {
    expect(c.best_practice).toBe(false);
    expect(c.name.length).toBeLessThanOrEqual(1000);
    expect(c.description.length).toBeGreaterThan(100);
    expect(c.description.length).toBeLessThanOrEqual(5000);
  }
  const first = duties.find((d) => d.order === 1)!;
  expect(f.controls[0]!.id).toBe(first.article[lang]);
});
test('unapproved text is marked as a draft in both files', () => {
  const [d] = duties;
  const draft = [{ ...d!, approved: false }];
  const final = [{ ...d!, approved: true }];
  expect(toProbo(draft, 'en').controls[0]!.description).toMatch(/draft/i);
  expect(toProbo(final, 'en').controls[0]!.description).not.toMatch(/draft/i);
  expect(toCsv(draft, 'bg')).toMatch(/чернова/i);
  expect(toCsv(final, 'bg')).not.toMatch(/чернова/i);
});
test('CSV opens correctly in Excel', () => {
  for (const [lang, sep] of [['bg', ';'], ['en', ',']] as const) {
    const csv = toCsv(duties, lang);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const rows = parseCsv(csv.slice(1), sep);
    expect(rows).toHaveLength(27);
    expect(new Set(rows.map((r) => r.length)).size).toBe(1);
    expect(rows[1]![1]).toBe(duties.find((d) => d.order === 1)!.title[lang]);
  }
});
test('quotes, separators, line breaks and formulas are safe in CSV', () => {
  const nasty = 'a "b"; c, d\nnext';
  const d = { ...duties[0]!, title: { bg: nasty, en: '=1+1' } };
  expect(parseCsv(toCsv([d], 'bg').slice(1), ';')[1]![1]).toBe(nasty);
  expect(parseCsv(toCsv([d], 'en').slice(1), ',')[1]![1]).toBe("'=1+1");
});
