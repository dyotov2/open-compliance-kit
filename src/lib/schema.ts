import { z } from 'astro/zod';

export type Lang = 'bg' | 'en';
export const langs: Lang[] = ['bg', 'en'];

/** Plain copy: never empty, no dashes, no exclamation marks. */
const copy = z
  .string()
  .trim()
  .min(1)
  .refine((s) => !/[—–!]/.test(s), 'no em or en dashes and no exclamation marks');
export const textSchema = z.object({ bg: copy, en: copy });
export type Text = z.infer<typeof textSchema>;

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const isoControl = z.string().regex(/^(A\.\d+\.\d+|\d+(\.\d+){1,2})$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Probo rejects longer descriptions. */
export const PROBO_LIMIT = 5000;

export const dutySchema = z
  .object({
    id,
    order: z.number().int(),
    article: textSchema,
    appliesTo: z.array(z.enum(['all', 'digital', 'domain'])).min(1),
    edition: z.string().min(1),
    reviewed: isoDate,
    approved: z.boolean(),
    iso27001: z.array(isoControl),
    title: textSchema,
    meaning: textSchema,
    lowCost: textSchema,
    evidence: z.object({ bg: z.array(copy).min(1), en: z.array(copy).min(1) }),
  })
  .refine(
    (d) =>
      langs.every(
        (l) =>
          [d.title[l], d.meaning[l], d.lowCost[l], ...d.evidence[l]].join('\n').length <
          PROBO_LIMIT - 200,
      ),
    'text is too long for Probo',
  );
export type Duty = z.infer<typeof dutySchema>;

export const basicSchema = z.object({
  id,
  order: z.number().int(),
  article: textSchema,
  title: textSchema,
  action: textSchema,
});
export type Basic = z.infer<typeof basicSchema>;
