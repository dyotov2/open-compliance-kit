import type { Text } from '../lib/schema';

export interface Site {
  name: Text;
  author: string;
  status: 'draft' | 'public';
  legalReview: { reviewer: string; date: string; ordinanceApplies: boolean } | null;
  edition: string;
  lastReview: string;
}

export const site: Site = {
  name: { bg: 'Open Compliance Kit', en: 'Open Compliance Kit' },
  author: 'Dimitar Yotov',
  status: 'draft',
  legalReview: null,
  edition: 'ДВ 55/2026',
  lastReview: '2026-12-23',
};
