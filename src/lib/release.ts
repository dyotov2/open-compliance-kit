import type { Site } from '../config/site.ts';
import { isStale } from './freshness.ts';
import type { Duty } from './schema.ts';

/** Everything that still blocks a public launch, in plain words. */
export function releaseProblems(site: Site, duties: Pick<Duty, 'id' | 'approved'>[], today = new Date()): string[] {
  const problems: string[] = [];
  const open = duties.filter((d) => !d.approved).map((d) => d.id);
  if (open.length) problems.push(`Duties not approved yet (${open.length}): ${open.join(', ')}`);
  if (!site.legalReview) problems.push('No legal review is recorded.');
  if (site.name.bg === 'Open Compliance Kit' || site.name.en === 'Open Compliance Kit')
    problems.push('The working name is still in use. Choose the final name.');
  if (isStale(site.lastReview, today)) problems.push('The last check of the law is over six months old.');
  if (site.legalReview?.ordinanceApplies && !duties.some((d) => d.id.startsWith('ord-')))
    problems.push('The legal review says the ordinance applies, but its duties are missing.');
  return problems;
}
