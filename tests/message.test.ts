import { expect, test } from 'vitest';
import copy from '../src/data/copy.yaml';
import messageData from '../src/data/message.yaml';
import { toProbo } from '../src/lib/exports';
import { buildMessage, followUp } from '../src/lib/message';
import { langs } from '../src/lib/schema';

test.each(langs)('the message in %s is ready to paste', (lang) => {
  const m = buildMessage({ lang, result: 'important', basics: ['ZZ-BASIC'] });
  expect(m).not.toMatch(/[{}–—!]|;$|undefined/m);
  expect(m.length).toBeLessThan(6000);
  const quoted = { bg: `показа „${copy.results.important.title.bg}“.`, en: `said “${copy.results.important.title.en}”.` };
  expect(m).toContain(quoted[lang]);
  expect(m).toContain(toProbo([], lang).name);
  expect(m).not.toContain('ZZ-BASIC');
});
test.each(langs)('the message in %s uses the basics when there are no duties to add', (lang) => {
  for (const result of ['not-covered', 'outside-kit'] as const) {
    const m = buildMessage({ lang, result, basics: ['ZZ-ONE', 'ZZ-TWO'] });
    expect(m).toContain('- ZZ-ONE\n- ZZ-TWO');
    expect(m).toContain(copy.results[result].title[lang]);
    expect(m).not.toMatch(/[{}–—!]|undefined/);
  }
});
test.each(langs)('every rule is in the message in %s', (lang) => {
  const rules = messageData.rules as Record<string, Record<string, string>>;
  expect(Object.keys(rules)).toEqual(['plan', 'drafts', 'proof', 'delete', 'outside', 'duties', 'secrets', 'unknown']);
  for (const result of ['essential', 'not-covered'] as const) {
    const m = buildMessage({ lang, result, basics: ['x'] });
    for (const rule of Object.values(rules)) expect(m).toContain(`- ${rule[lang]!.replace('{framework}', toProbo([], lang).name)}`);
  }
});
test('Claude may not publish, archive or invite, and keeps the duties when the result is unsure', () => {
  const m = buildMessage({ lang: 'en', result: 'possible', basics: [] });
  expect(m).toContain('Never delete, archive or publish anything.');
  expect(m).toContain('Do not invite people');
  expect(m).toContain('If it is not certain whether the Act applies to us, keep the duties');
});
test.each(langs)('the follow-up in %s asks and changes nothing', (lang) => {
  expect(followUp(lang)).toBe(messageData.followUp[lang]);
  expect(followUp(lang)).not.toMatch(/[–—!]/);
});
