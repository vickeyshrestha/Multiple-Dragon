import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    restoreMocks: true,
    // The 3D flight and river tests simulate whole fights; on a busy computer they need more than the default 5 s.
    testTimeout: 20000,
  },
});
