import type { Main } from './assess';

export interface RawTask {
  name: string;
  state: 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'DONE' | 'CANCELED' | 'DUPLICATE';
  deadline: string | null;
}
export interface Raw {
  context: Record<'product' | 'architecture' | 'team' | 'processes' | 'customers', string | null> | null;
  /** null when our framework is not in Probo. */
  duties: { linked: boolean }[] | null;
  tasks: RawTask[];
  drafts: number;
}
export interface Figures {
  described: boolean;
  duties: number | null;
  dutiesLinked: number;
  tasks: { done: number; open: number; late: number };
  urgent: RawTask | null;
  drafts: number;
}
export type Step = 'result' | 'duties' | 'connect' | 'context' | 'plan' | 'work';

/** Whether this result calls for the duties of the Act, or only for the supplier basics. */
export const needsDuties = (result: Main): boolean => result !== 'not-covered' && result !== 'outside-kit';

const isOpen = (t: RawTask) => t.state === 'BACKLOG' || t.state === 'TODO' || t.state === 'IN_PROGRESS';
/** A deadline is a day, as in Probo. The hour in it means nothing. */
export const dueDay = (t: RawTask): string | null => t.deadline?.slice(0, 10) ?? null;
const order = (t: RawTask) => dueDay(t) ?? '9999';

export function summarize(raw: Raw, now: Date): Figures {
  const open = raw.tasks.filter(isOpen);
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  return {
    described: Boolean(raw.context?.product?.trim()),
    duties: raw.duties?.length ?? null,
    dutiesLinked: raw.duties?.filter((d) => d.linked).length ?? 0,
    tasks: {
      done: raw.tasks.filter((t) => t.state === 'DONE').length,
      open: open.length,
      late: open.filter((t) => order(t) < today).length,
    },
    urgent: open.reduce<RawTask | null>((first, t) => (first && order(first) <= order(t) ? first : t), null),
    drafts: raw.drafts,
  };
}

/** The one thing to do next. What Probo holds counts for more than what this browser remembers. */
export function nextStep({ result, connected, figures }: { result: Main | null; connected: boolean; figures: Figures }): Step {
  if (result && needsDuties(result) && figures.duties === null) return 'duties';
  if (figures.tasks.done + figures.tasks.open > 0) return 'work';
  if (!result) return 'result';
  if (figures.described) return 'plan';
  return connected ? 'context' : 'connect';
}
