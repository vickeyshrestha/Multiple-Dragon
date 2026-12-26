import { expect, it } from 'vitest';
import { isNewerVersion } from '../src/version';

it.each([
  ['1.2.66', '1.2.65', true],
  ['v1.2.66', '1.2.65', true],
  ['1.2.10', '1.2.9', true], // numbers, not text
  ['1.3', '1.2.65', true],
  ['2.0.0', '1.99.99', true],
  ['1.2.65', '1.2.65', false],
  ['1.2.0', '1.2', false],
  ['1.2.64', '1.2.65', false],
  ['', '1.2.65', false], // a failed lookup never offers an update
])('update check: latest %s, installed %s -> %s', (latest, current, expected) => {
  expect(isNewerVersion(latest, current)).toBe(expected);
});
