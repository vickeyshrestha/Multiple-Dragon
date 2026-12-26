import { afterEach, beforeEach, vi } from 'vitest';

// The game talks to a live Supabase project: tests must never reach it (or any other server).
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => {
      throw new Error('network disabled in tests');
    },
  }),
}));

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', () => Promise.reject(new Error('network disabled in tests')));
});
afterEach(() => {
  vi.unstubAllGlobals();
});
