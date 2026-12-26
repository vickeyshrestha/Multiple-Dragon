import { expect, it, vi } from 'vitest';
import { ShmupLoader } from '../src/shmupLoader';

const run = (l: ShmupLoader, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.05) l.update(0.05, 100, 100);
};

it('holds the loading screen until every asset is ready, then finishes once', () => {
  let ready = false;
  const done = vi.fn();
  const l = new ShmupLoader([{ ready: () => true }, { ready: () => ready }], 'T', done);
  run(l, 5);
  expect(done).not.toHaveBeenCalled();
  ready = true;
  run(l, 2);
  expect(done).toHaveBeenCalledTimes(1);
});

it('a file that never loads cannot hang the stage', () => {
  const done = vi.fn();
  run(new ShmupLoader([{ ready: () => false }], 'T', done), 25);
  expect(done).toHaveBeenCalledTimes(1);
});
