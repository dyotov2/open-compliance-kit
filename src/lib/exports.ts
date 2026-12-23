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

export function toProbo(duties: Duty[], lang: Lang) {
  const t = labels[lang];
  return {
    id: `BG-ZKS-${lang.toUpperCase()}`,
    name: t.name,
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

export function toCsv(duties: Duty[], lang: Lang): string {
  const t = labels[lang];
  const sep = lang === 'bg' ? ';' : ','; // What Excel expects in each regional setting.
  const cell = (s: string) => {
    const safe = /^[=+\-@\t]/.test(s) ? `'${s}` : s; // Keeps a spreadsheet from running text as a formula.
    return /["\r\n;,]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  const rows = [
    [...t.head, t.low, t.evidence, t.applies, t.iso, t.edition, t.checked, t.status],
    ...inOrder(duties).map((d) => [
      d.article[lang], d.title[lang], d.meaning[lang], d.lowCost[lang], d.evidence[lang].join('\n'), appliesTo(d, lang),
      d.iso27001.join(', '), d.edition, d.reviewed, d.approved ? t.approved : t.draft,
    ]),
  ];
  return `\ufeff${rows.map((r) => r.map(cell).join(sep)).join('\r\n')}\r\n`;
}
