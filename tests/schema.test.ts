import { expect, test } from 'vitest';
import { basicSchema, dutySchema } from '../src/lib/schema';

const duty = {
  id: '22-2-3',
  order: 7,
  article: { bg: 'чл. 22, ал. 2, т. 3', en: 'Art. 22(2)(3)' },
  appliesTo: ['all'],
  edition: 'ДВ 55/2026',
  reviewed: '2026-12-23',
  approved: false,
  iso27001: ['A.5.24', '9.2.1'],
  title: { bg: 'Резервни копия', en: 'Backups' },
  meaning: { bg: 'Пазете копия.', en: 'Keep copies.' },
  lowCost: { bg: 'Проверете ги.', en: 'Test them.' },
  evidence: { bg: ['Дневник', 'Тест'], en: ['Log', 'Test'] },
};
const ok = (change: object) => dutySchema.safeParse({ ...duty, ...change }).success;

test('accepts a complete duty', () => expect(ok({})).toBe(true));
test('rejects a duty with missing English text', () => {
  expect(ok({ meaning: { bg: 'Пазете копия.' } })).toBe(false);
  expect(ok({ meaning: { bg: 'Пазете копия.', en: ' ' } })).toBe(false);
});
test.each(['a — b', 'a – b', 'Now!'])('rejects dash or exclamation mark in %s', (bad) => {
  expect(ok({ title: { bg: 'Текст', en: bad } })).toBe(false);
  expect(ok({ evidence: { bg: ['x', bad], en: ['x', 'y'] } })).toBe(false);
});
test('rejects a combined text over 5000 characters', () => {
  expect(ok({ meaning: { bg: 'а'.repeat(4990), en: 'x' } })).toBe(false);
});
test('rejects an ISO value that is not a control number', () => {
  expect(ok({ iso27001: ['A.5.24 Incident planning'] })).toBe(false);
});
test('basics follow the same text rules', () => {
  const basic = { id: 'backups', order: 1, article: duty.article, title: duty.title, action: duty.lowCost };
  expect(basicSchema.safeParse(basic).success).toBe(true);
  expect(basicSchema.safeParse({ ...basic, action: { bg: 'Да!', en: 'Yes' } }).success).toBe(false);
});
