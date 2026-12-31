import { describe, expect, test } from 'vitest';
process.env.TZ = 'Europe/Sofia';
import type { Main } from '../src/lib/assess';
import { type Raw, type RawTask, needsDuties, nextStep, summarize } from '../src/lib/progress';

const now = new Date(2027, 0, 5, 9, 30);
/** Probo keeps a deadline as a day at 00:00 UTC. Claude may send any hour of that day. */
const at = (day: number, time = '00:00:00') => `2027-01-${String(day).padStart(2, '0')}T${time}Z`;
const task = (state: RawTask['state'], deadline: string | null = null, name = 'x'): RawTask => ({ name, state, deadline });
const none = { product: null, architecture: null, team: null, processes: null, customers: null };
const raw = (over: Partial<Raw> = {}): Raw => ({ context: none, duties: null, tasks: [], drafts: 0, ...over });

describe('summarize', () => {
  test('counts done, open and late tasks and ignores cancelled ones', () => {
    const { tasks } = summarize(raw({
      tasks: [task('TODO', at(4)), task('BACKLOG'), task('DONE', at(4)), task('CANCELED', at(4)), task('DUPLICATE')],
    }), now);
    expect(tasks).toEqual({ done: 1, open: 2, late: 1 });
  });
  test('a task due today is not late at any hour', () => {
    for (const time of ['00:00:00', '08:00:00', '23:59:59']) expect(summarize(raw({ tasks: [task('TODO', at(5, time))] }), now).tasks.late).toBe(0);
  });
  test('a task due yesterday is late at any hour, also east of UTC', () => {
    for (const time of ['00:00:00', '23:59:59']) expect(summarize(raw({ tasks: [task('TODO', at(4, time))] }), now).tasks.late).toBe(1);
  });
  test('the urgent task is the open one with the nearest date', () => {
    const tasks = [task('TODO', null, 'no date'), task('TODO', at(9), 'later'), task('DONE', at(1), 'done'), task('IN_PROGRESS', at(3), 'first')];
    expect(summarize(raw({ tasks }), now).urgent?.name).toBe('first');
  });
  test('without dates the urgent task is the first open one', () => {
    expect(summarize(raw({ tasks: [task('DONE'), task('TODO', null, 'a'), task('TODO', null, 'b')] }), now).urgent?.name).toBe('a');
    expect(summarize(raw({ tasks: [task('DONE')] }), now).urgent).toBeNull();
  });
  test('the company is described when the product has text', () => {
    expect(summarize(raw({ context: { ...none, product: '  \n' } }), now).described).toBe(false);
    expect(summarize(raw({ context: null }), now).described).toBe(false);
    expect(summarize(raw({ context: { ...none, product: 'Софтуер' } }), now).described).toBe(true);
  });
  test('missing duties are not the same as zero duties', () => {
    expect(summarize(raw(), now)).toMatchObject({ duties: null, dutiesLinked: 0 });
    expect(summarize(raw({ duties: [{ linked: true }, { linked: false }], drafts: 3 }), now)).toMatchObject({ duties: 2, dutiesLinked: 1, drafts: 3 });
  });
});

describe('nextStep', () => {
  const step = (result: Main | null, connected: boolean, over: Partial<Raw> = {}) =>
    nextStep({ result, connected, figures: summarize(raw(over), now) });
  const duties = [{ linked: false }];
  const context = { ...none, product: 'Софтуер' };
  const tasks = [task('TODO')];

  test('starts with the result', () => expect(step(null, false)).toBe('result'));
  test.each(['essential', 'important', 'limited', 'possible'] as const)('%s needs the duties', (r) => {
    expect(needsDuties(r)).toBe(true);
    expect(step(r, true, { context, tasks })).toBe('duties');
    expect(step(r, false, { duties })).toBe('connect');
  });
  test.each(['not-covered', 'outside-kit'] as const)('%s goes on without the duties', (r) => {
    expect(needsDuties(r)).toBe(false);
    expect(step(r, false)).toBe('connect');
  });
  test('after connecting comes the company', () => expect(step('important', true, { duties })).toBe('context'));
  test('a described company shows that Claude was connected, even in another browser', () =>
    expect(step('important', false, { duties, context })).toBe('plan'));
  test('with tasks there is work', () => {
    expect(step('important', true, { duties, context, tasks })).toBe('work');
    expect(step('important', true, { duties, context, tasks: [task('DONE')] })).toBe('work');
    expect(step('important', true, { duties, context, tasks: [task('CANCELED')] })).toBe('plan');
  });
  test('a colleague in a new browser sees the work, not the first question', () => expect(step(null, false, { duties, context, tasks })).toBe('work'));
});
