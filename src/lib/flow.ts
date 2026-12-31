import { type Answers, type Group, activities } from './assess';

export type Question = keyof Answers;

const groupsOf = (ids: string[] = []) =>
  activities.filter((a) => ids.includes(a.id)).map((a) => a.group);

export function visibleQuestions(a: Partial<Answers>): Question[] {
  if (a.kind && a.kind !== 'company') return ['kind'];
  const ids = a.activities ?? [];
  const listed = ids.includes('unknown') || activities.some((x) => x.annex !== null && ids.includes(x.id));
  return [
    'kind', 'activities', 'jurisdiction', 'designated', 'staff', 'turnover', 'assets', 'sameSizeLastYear',
    'groupLinks', 'electronicPublicServices', 'criticalResearch',
    ...(listed ? (['soleProvider', 'safetyImpact'] as const) : []),
  ];
}

const neutral: Answers = {
  kind: 'company', activities: ['unknown'], staff: 'unknown', turnover: 'unknown', assets: 'unknown',
  sameSizeLastYear: 'unknown', groupLinks: 'unknown', designated: 'unknown', jurisdiction: 'unknown',
  electronicPublicServices: 'no', criticalResearch: 'no', soleProvider: 'no', safetyImpact: 'no',
};

/** Keeps only answers to questions that are still shown, so an old hidden answer cannot count. */
export function complete(a: Partial<Answers>): Answers {
  const visible = visibleQuestions(a);
  const kept = Object.entries(a).filter(([k, v]) => v !== undefined && visible.includes(k as Question));
  return { ...neutral, ...Object.fromEntries(kept) };
}

const DIGITAL: Group[] = ['digital', 'dns', 'tld', 'domain-registration'];

export function jurisdictionWording(ids: string[] = []): 'default' | 'digital' | 'telecom' {
  const groups = groupsOf(ids);
  if (groups.some((g) => DIGITAL.includes(g))) return 'digital';
  return groups.includes('telecom') ? 'telecom' : 'default';
}
