import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CRYSTALWING_FAREWELL_LINE, CRYSTALWING_TAUNTS } from '../src/characterStories';

it('the dragon knows the second head is only a box', () => {
  for (const line of [...CRYSTALWING_TAUNTS, CRYSTALWING_FAREWELL_LINE]) expect(line).not.toMatch(/(two|2|both|second)[ -]*heads?/i);
  expect(CRYSTALWING_TAUNTS.filter((l) => /box|cardboard|disguise|drew/i.test(l)).length).toBeGreaterThanOrEqual(4);
  expect(new Set(CRYSTALWING_TAUNTS).size).toBe(CRYSTALWING_TAUNTS.length);
});

it('his talk card shows the box, not the picture with a real second head', () => {
  expect(readFileSync('src/engine.ts', 'utf8')).not.toContain("'quesadilla2/q_01.png'");
});
