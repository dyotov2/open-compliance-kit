import type { Text } from '../lib/schema.ts';

export interface Site {
  name: Text;
  author: string;
  status: 'draft' | 'public';
  legalReview: { reviewer: string; date: string; ordinanceApplies: boolean } | null;
  edition: string;
  lastReview: string;
  /** Set after the Railway template is published. The button stays hidden until then. */
  deployUrl: string | null;
  /** Public address of the source code, shown on the About page when set. */
  repoUrl: string | null;
  /** Public address of this website, used by the start page to link to the check. */
  publicUrl: string | null;
}

export const site: Site = {
  name: { bg: 'Open Compliance Kit', en: 'Open Compliance Kit' },
  author: 'Dimitar Yotov',
  status: 'draft',
  legalReview: null,
  edition: 'ДВ 55/2026',
  lastReview: '2026-12-23',
  deployUrl: null,
  repoUrl: 'https://github.com/dyotov2/open-compliance-kit',
  publicUrl: null,
};
