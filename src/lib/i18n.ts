import type { Lang, Text } from './schema';

export const routes = {
  home: { bg: '/', en: '/en/' },
  check: { bg: '/proverka/', en: '/en/check/' },
  duties: { bg: '/zadalzheniya/', en: '/en/duties/' },
  basics: { bg: '/dostavchici/', en: '/en/supplier-basics/' },
  penalties: { bg: '/sanktsii/', en: '/en/penalties/' },
  about: { bg: '/za-proekta/', en: '/en/about/' },
} satisfies Record<string, Text>;

export const dutyPath = (id: string): Text => ({ bg: `${routes.duties.bg}${id}/`, en: `${routes.duties.en}${id}/` });
export const other = (lang: Lang): Lang => (lang === 'bg' ? 'en' : 'bg');
export const formatDate = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === 'bg' ? 'bg-BG' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso));
export const formatNumber = (n: number, lang: Lang) =>
  n.toLocaleString(lang === 'bg' ? 'bg-BG' : 'en-GB', { useGrouping: true });
/** "ДВ 55/2026" reads "SG 55/2026" in English. */
export const edition = (s: string, lang: Lang) => (lang === 'bg' ? s : s.replace('ДВ', 'State Gazette'));
/** The first sentence of a text, for page descriptions. A full stop inside „чл. 22“ does not end it. */
export const firstSentence = (s: string) => s.split(/(?<=[.?])\s+(?=[A-ZА-Я])/)[0]!;
export const fill = (s: string, v: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k]));
