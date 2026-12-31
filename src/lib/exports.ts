import { strToU8, zipSync } from 'fflate';
import type { Duty, Lang } from './schema';

const labels = {
  bg: {
    name: 'Закон за киберсигурност (България)', low: 'Как да започнете с малък бюджет', evidence: 'Какво може да покажете',
    applies: 'За кого се отнася', edition: 'Редакция на закона', checked: 'Проверено на', iso: 'ISO 27001',
    draft: 'ЧЕРНОВА. Текстът още не е прегледан и одобрен.', status: 'Състояние', approved: 'Одобрен',
    head: ['Член', 'Задължение', 'Какво иска законът'],
    who: { all: 'Всички съществени и важни субекти', digital: 'Някои цифрови услуги', domain: 'Регистрация на домейни' },
  },
  en: {
    name: 'Cybersecurity Act (Bulgaria)', low: 'How to start on a small budget', evidence: 'What you could show',
    applies: 'Who it applies to', edition: 'Edition of the Act', checked: 'Checked on', iso: 'ISO 27001',
    draft: 'DRAFT. This text has not been reviewed and approved yet.', status: 'Status', approved: 'Approved',
    head: ['Article', 'Duty', 'What the law asks'],
    who: { all: 'All essential and important entities', digital: 'Some digital services', domain: 'Domain registration' },
  },
};

const inOrder = (duties: Duty[]) => [...duties].sort((a, b) => a.order - b.order);
export const appliesTo = (d: Duty, lang: Lang) => d.appliesTo.map((w) => labels[lang].who[w]).join(', ');

/** The name of our framework in Probo. The start page and Claude find it by this name. */
export const frameworkName = (lang: Lang): string => labels[lang].name;

/** A line in the text of each of our duties, for when somebody renames the framework. */
export const dutyMark = (lang: Lang): string => labels[lang].low;

export function toProbo(duties: Duty[], lang: Lang) {
  const t = labels[lang];
  return {
    // The same in both languages. Probo refuses a second framework with this id in one company.
    id: 'BG-ZKS',
    name: frameworkName(lang),
    controls: inOrder(duties).map((d) => ({
      id: d.article[lang],
      name: d.title[lang],
      description: [
        ...(d.approved ? [] : [t.draft]),
        d.meaning[lang],
        `${t.low}\n${d.lowCost[lang]}`,
        `${t.evidence}\n${d.evidence[lang].map((e) => `- ${e}`).join('\n')}`,
        `${t.applies}: ${appliesTo(d, lang)}\n${t.edition}: ${d.edition}\n${t.checked}: ${d.reviewed}` +
          (d.iso27001.length ? `\n${t.iso}: ${d.iso27001.join(', ')}` : ''),
      ].join('\n\n'),
      best_practice: false,
    })),
  };
}

/** The file to import into Probo. */
export const proboFile = (duties: Duty[], lang: Lang): string => JSON.stringify(toProbo(duties, lang), null, 2);

function table(duties: Duty[], lang: Lang): string[][] {
  const t = labels[lang];
  return [
    [...t.head, t.low, t.evidence, t.applies, t.iso, t.edition, t.checked, t.status],
    ...inOrder(duties).map((d) => [
      d.article[lang], d.title[lang], d.meaning[lang], d.lowCost[lang], d.evidence[lang].join('\n'), appliesTo(d, lang),
      d.iso27001.join(', '), d.edition, d.reviewed, d.approved ? t.approved : t.draft,
    ]),
  ];
}

export function toCsv(duties: Duty[], lang: Lang): string {
  const sep = lang === 'bg' ? ';' : ','; // What Excel expects in each regional setting.
  const cell = (s: string) => {
    const safe = /^[=+\-@\t]/.test(s) ? `'${s}` : s; // Keeps a spreadsheet from running text as a formula.
    return /["\r\n;,]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  const rows = table(duties, lang);
  return `\ufeff${rows.map((r) => r.map(cell).join(sep)).join('\r\n')}\r\n`;
}

/** A minimal Excel workbook. Unlike CSV it opens the same under every regional setting. */
export function toXlsx(duties: Duty[], lang: Lang): Uint8Array {
  const xml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const ns = 'http://schemas.openxmlformats.org';
  const main = `${ns}/spreadsheetml/2006/main`;
  const rel = `${ns}/officeDocument/2006/relationships`;
  const widths = [18, 32, 60, 60, 45, 24, 20, 14, 14, 22];
  const rows = table(duties, lang)
    .map((r, i) => `<row r="${i + 1}">${r.map((c, j) =>
      `<c r="${String.fromCharCode(65 + j)}${i + 1}" s="${i ? 1 : 2}" t="inlineStr"><is><t xml:space="preserve">${xml(c)}</t></is></c>`).join('')}</row>`)
    .join('');
  const files: Record<string, string> = {
    '[Content_Types].xml': `<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${lang === 'bg' ? 'Задължения' : 'Duties'}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf fontId="1" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData></worksheet>`,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) =>
    [k, strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${v}`)])), { mtime: new Date('2026-01-01') });
}
