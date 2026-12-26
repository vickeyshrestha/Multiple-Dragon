import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import pkg from '../package.json';
import lock from '../package-lock.json';

it('Android and package.json carry the same version (the in-app updater compares them)', () => {
  const gradle = readFileSync('android/app/build.gradle', 'utf8');
  expect(/versionName "([^"]+)"/.exec(gradle)?.[1]).toBe(pkg.version);
});

it('all Capacitor packages are on the same major version', () => {
  const majors = Object.entries(lock.packages as Record<string, { version?: string }>)
    .filter(([name]) => /^node_modules\/@capacitor\/(android|cli|core)$/.test(name))
    .map(([, p]) => p.version?.split('.')[0]);
  expect(majors).toHaveLength(3);
  expect(new Set(majors).size).toBe(1);
});
