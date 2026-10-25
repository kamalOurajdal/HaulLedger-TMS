import { defineConfig } from 'vitest/config';
import { nestMetadata } from './test/vitest-nest.js';
export default defineConfig({
  plugins: [nestMetadata()],
  test: {
    globals: true,
    include: ['test/**/*.integration-spec.ts'],
    setupFiles: ['./test/database-setup.ts'],
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
});
