import { defineConfig } from 'vitest/config';
import { nestMetadata } from './test/vitest-nest.js';
export default defineConfig({
  plugins: [nestMetadata()],
  test: {
    globals: true,
    include: ['src/**/*.spec.ts'],
    setupFiles: ['./test/setup.ts'],
  },
});
