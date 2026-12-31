import { expect, test } from 'vitest';
import { isStale } from '../src/lib/freshness';

test('not stale exactly six months later', () => expect(isStale('2026-12-23', new Date(2027, 5, 23))).toBe(false));
test('stale one day after that', () => expect(isStale('2026-12-23', new Date(2027, 5, 24))).toBe(true));
test('handles short months', () => {
  expect(isStale('2026-08-31', new Date(2027, 1, 28))).toBe(false);
  expect(isStale('2026-08-31', new Date(2027, 2, 1))).toBe(true);
});
