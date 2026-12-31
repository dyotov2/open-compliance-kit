// Lists what still blocks a public launch. Exits with 1 when something does.
// With --if-public it only checks once the site is marked as public.
import { readFileSync, readdirSync } from 'node:fs';
import YAML from 'yaml';
import { site } from '../src/config/site.ts';
import { releaseProblems } from '../src/lib/release.ts';

if (process.argv.includes('--if-public') && site.status !== 'public') {
  console.log('The site is a draft, so the launch check is skipped.');
  process.exit(0);
}
const dir = new URL('../src/content/duties/', import.meta.url);
const duties = readdirSync(dir).map((f) => YAML.parse(readFileSync(new URL(f, dir), 'utf8')));
const problems = releaseProblems(site, duties);
if (problems.length) {
  console.error(`Not ready for a public launch.\n${problems.map((p) => `- ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('Ready for a public launch. The checklist in docs/launch-checklist.md still needs a person.');
