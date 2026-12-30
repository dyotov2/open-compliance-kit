import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import YAML from 'yaml';
import { strFromU8, unzipSync } from 'fflate';
import { toCsv, toProbo, toXlsx } from '../src/lib/exports';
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
test.each(['+1', '-1', '@a', '\t=1'])('a cell starting with %j cannot run as a formula', (text) => {
  const d = { ...duties[0]!, title: { bg: text, en: text } };
  expect(parseCsv(toCsv([d], 'en').slice(1), ',')[1]![1]).toBe(`'${text}`);
});
test('Excel file holds every duty as text, whatever the regional setting', () => {
  const nasty = '=1+1 <b> & "x"\nnext';
  const files = unzipSync(toXlsx([{ ...duties[0]!, title: { bg: nasty, en: nasty } }, ...duties.slice(1)], 'bg'));
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml']!);
  expect(sheet.match(/<row /g)).toHaveLength(27);
  expect(sheet).toContain('=1+1 &lt;b&gt; &amp; "x"\nnext');
  expect(sheet).not.toContain('<f>');
  expect(sheet).toContain('Как да започнете с малък бюджет');
});
test('both languages share one id, so Probo never holds the duties twice', () => {
  expect(toProbo([], 'bg').id).toBe('BG-ZKS');
  expect(toProbo([], 'en').id).toBe('BG-ZKS');
});
