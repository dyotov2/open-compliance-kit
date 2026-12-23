import copy from '../data/copy.yaml';
import data from '../data/message.yaml';
import type { Main } from './assess';
import { frameworkName } from './exports';
import { fill } from './i18n';
import { needsDuties } from './progress';
import type { Lang } from './schema';

/** The message a customer pastes into Claude to set up their compliance in Probo. */
export function buildMessage({ lang, result, basics }: { lang: Lang; result: Main; basics: string[] }): string {
  const duties = needsDuties(result);
  const s = data.steps;
  const steps = [
    s.read[lang],
    s.ask[lang],
    s.save[lang],
    [s.plan, ...(duties ? [data.dutiesScope] : []), data.wait].map((part) => part[lang]).join(' '),
    duties ? s.create[lang] : data.createBasics[lang],
    s.finish[lang],
  ];
  const rules = Object.entries<Record<Lang, string>>(data.rules).filter(([key]) => duties || key !== 'duties');
  const text = [
    data.intro[lang],
    data.checkSaid[lang],
    [data.orderTitle[lang], ...steps.map((step, i) => `${i + 1}. ${step}`)].join('\n'),
    [data.rulesTitle[lang], ...rules.map(([, rule]) => `- ${rule[lang]}`)].join('\n'),
    ...(duties ? [] : [[data.basicsTitle[lang], ...basics.map((b) => `- ${b}`)].join('\n')]),
  ].join('\n\n');
  return fill(text, { result: copy.results[result].title[lang], framework: frameworkName(lang) });
}

/** Asks Claude to explain the state of things. It changes nothing. */
export const followUp = (lang: Lang): string => data.followUp[lang];
