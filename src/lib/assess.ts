import activityData from '../data/activities.yaml';
import type { Text } from './schema';

export type Tri = 'yes' | 'no' | 'unknown';
export type Size = 'below' | 'medium' | 'above';
export type Group =
  | 'telecom' | 'trust-qualified' | 'trust-other' | 'tld' | 'dns' | 'digital'
  | 'domain-registration' | 'postal' | 'financial' | 'unclear' | 'other';
export interface Activity { id: string; annex: 1 | 2 | null; group: Group; sector: Text; label: Text }
export const activities: Activity[] = activityData;

export interface Answers {
  kind: 'company' | 'public-body' | 'court';
  activities: string[];
  staff: 'lt50' | '50to249' | 'ge250' | 'unknown';
  turnover: 'le10' | 'le50' | 'gt50' | 'unknown';
  assets: 'le10' | 'le43' | 'gt43' | 'unknown';
  sameSizeLastYear: Tri;
  groupLinks: Tri;
  designated: 'no' | 'essential' | 'important' | 'former-operator' | 'critical' | 'unclear' | 'unknown';
  electronicPublicServices: Tri;
  criticalResearch: Tri;
  soleProvider: Tri;
  safetyImpact: Tri;
  jurisdiction: Tri;
}
export type Main = 'outside-kit' | 'essential' | 'important' | 'limited' | 'possible' | 'not-covered';
export type Flag =
  | 'maybe-essential' | 'dora' | 'other-country' | 'eu-2024-2690' | 'second-ordinance' | 'authority-can-designate'
  | 'scope-unclear' | 'domain-duties';
export interface Result { main: Main; flags: Flag[]; articles: string[]; findOut: (keyof Answers)[] }

const SIZES: Size[] = ['below', 'medium', 'above'];
export const values = {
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
} as const;

type Row = Pick<Activity, 'annex' | 'group'>;
/** One case per kind of activity with its own rule, so "I do not know" can never hide one. */
const UNKNOWN_ACTIVITIES: Row[][] = [
  [], ...([
    [1, 'other'], [2, 'other'], [1, 'dns'], [1, 'telecom'], [1, 'trust-other'], [null, 'domain-registration'],
  ] as [Row['annex'], Group][]).map(([annex, group]) => [{ annex, group }]),
];

/** SME Act, Art. 3. Staff below the limit AND (turnover OR assets) within it. */
function knownSize(a: Answers): Size {
  if (a.staff === 'lt50' && (a.turnover === 'le10' || a.assets === 'le10')) return 'below';
  if (a.staff === 'ge250' || (a.turnover === 'gt50' && a.assets === 'gt43')) return 'above';
  return 'medium';
}

function sizesOf(a: Answers): Size[] {
  if (a.sameSizeLastYear !== 'yes') return SIZES;
  const size = knownSize(a);
  // Partner and linked companies can only add to the figures.
  return a.groupLinks === 'no' ? [size] : SIZES.slice(SIZES.indexOf(size));
}

function expand(a: Answers, keys: (keyof typeof values)[]): Answers[] {
  return keys.reduce<Answers[]>(
    (all, k) => (a[k] === 'unknown' ? all.flatMap((x) => values[k].map((v) => ({ ...x, [k]: v }) as Answers)) : all),
    [a],
  );
}

export function possibleSizes(a: Answers): Size[] {
  const found = new Set(
    expand(a, ['staff', 'turnover', 'assets', 'sameSizeLastYear', 'groupLinks']).flatMap(sizesOf),
  );
  return SIZES.filter((s) => found.has(s));
}

/** One fully known case. The first matching rule wins. Returns the result and the articles behind it. */
function classify(a: Answers, rows: Row[], size: Size): [Main, string[]] {
  const has = (...g: Group[]) => rows.some((r) => g.includes(r.group));
  const listed = rows.some((r) => r.annex !== null);

  if (a.kind === 'public-body') return ['outside-kit', ['4-1', '4a-1-4']];
  if (a.kind === 'court') return ['outside-kit', ['4-9']];
  if (a.designated === 'essential') return ['essential', ['4a-1-5']];
  if (a.designated === 'critical') return ['essential', ['4-4', '4a-1-6']];
  if (a.designated === 'former-operator') return ['essential', ['4a-1-7']];
  if (has('trust-qualified', 'tld', 'dns')) return ['essential', ['4-3', '4a-1-2']];
  if (rows.some((r) => r.annex === 1) && size === 'above') return ['essential', ['4-2', '4a-1-1']];
  if (has('telecom') && size !== 'below') return ['essential', ['4-3', '4a-1-3']];
  if (a.designated === 'important' || a.designated === 'unclear') return ['important', ['4a-2']];
  if (has('telecom', 'trust-other')) return ['important', ['4-3', '4a-2']];
  // "unclear" rows are activities where the Act can also be read more narrowly.
  if (rows.some((r) => r.annex !== null && r.group !== 'unclear') && size !== 'below') return ['important', ['4-2', '4a-2']];
  if (a.criticalResearch === 'yes') return ['outside-kit', ['4-6']];
  const maybe = [
    ...(listed && size !== 'below' ? ['4-2'] : []),
    ...(a.electronicPublicServices === 'yes' ? ['4-7', '4-8'] : []),
    ...(listed && (a.soleProvider === 'yes' || a.safetyImpact === 'yes') ? ['4-3'] : []),
  ];
  const domains = has('domain-registration') ? ['4-5'] : [];
  if (maybe.length) return ['possible', [...maybe, ...domains]];
  if (domains.length) return ['limited', domains];
  return ['not-covered', ['4-2']];
}

const unique = <T>(list: T[]) => [...new Set(list)];

export function assess(a: Answers): Result {
  const known = activities.filter((x) => a.activities.includes(x.id));
  const rowSets: Row[][] = a.activities.includes('unknown') ? UNKNOWN_ACTIVITIES : [known];
  const cases = expand(a, Object.keys(values) as (keyof typeof values)[]).flatMap((x) =>
    rowSets.map((rows, i) => ({ x, i, hits: sizesOf(x).map((s) => classify(x, rows, s)) })),
  );

  const hits = cases.flatMap((c) => c.hits);
  const mains = unique(hits.map(([m]) => m));
  const coveredEitherWay = mains.every((m) => m === 'essential' || m === 'important');
  let main: Main = mains.length === 1 ? mains[0]! : coveredEitherWay ? 'important' : 'possible';

  const findOut: (keyof Answers)[] = [];
  const outcome = (c: (typeof cases)[number]) => unique(c.hits.map(([m]) => m)).sort().join();
  const matters = (key: string, keyOf: (c: (typeof cases)[number]) => string) => {
    const seen = new Map<string, string>();
    return cases.some((c) => {
      const rest = keyOf(c);
      const before = seen.get(rest);
      seen.set(rest, outcome(c));
      return before !== undefined && before !== outcome(c);
    }) && findOut.push(key as keyof Answers);
  };
  if (rowSets.length > 1) matters('activities', (c) => JSON.stringify(c.x));
  for (const k of Object.keys(values) as (keyof typeof values)[])
    if (a[k] === 'unknown') matters(k, (c) => JSON.stringify({ ...c.x, [k]: 0 }) + c.i);
  // A known "yes, we have linked companies" still leaves the real size open.
  const sizeOpen = cases.some((c) => unique(c.hits.map(([m]) => m)).length > 1);
  if (sizeOpen && a.groupLinks === 'yes') findOut.push('groupLinks');
  if (sizeOpen && a.sameSizeLastYear === 'no') findOut.push('sameSizeLastYear');

  // A "yes" that only makes the Act possible still needs checking.
  if (main === 'possible')
    for (const k of ['electronicPublicServices', 'soleProvider', 'safetyImpact'] as const)
      if (a[k] === 'yes') findOut.push(k);

  const articles = unique(hits.flatMap(([, art]) => art));
  const flags: Flag[] = [];
  if (main !== 'outside-kit' && a.jurisdiction !== 'yes') {
    // A Bulgarian authority names only entities under Bulgarian law, so its letter outweighs a doubt.
    const named = a.designated !== 'no' && a.designated !== 'unknown';
    if (!named || a.jurisdiction === 'no') main = 'possible';
    flags.push('other-country');
    articles.push('27a');
    if (a.jurisdiction === 'unknown') findOut.push('jurisdiction');
  }
  if (main === 'important' && (mains.length > 1 || a.designated === 'unclear')) flags.push('maybe-essential');

  const has = (...g: Group[]) => known.some((r) => g.includes(r.group));
  if (has('financial')) {
    flags.push('dora');
    articles.push('6a');
  }
  if (main === 'possible' && has('unclear')) flags.push('scope-unclear');
  if (main === 'possible' && a.jurisdiction === 'yes' && has('domain-registration')) flags.push('domain-duties');
  if ((main === 'not-covered' || main === 'limited') && known.some((r) => r.annex !== null))
    flags.push('authority-can-designate');
  if (main !== 'not-covered') {
    if (has('trust-qualified', 'trust-other', 'tld', 'dns', 'digital')) flags.push('eu-2024-2690');
    if (has('telecom', 'trust-qualified', 'trust-other', 'postal')) flags.push('second-ordinance');
  }
  return { main, flags, articles, findOut: unique(findOut) };
}
