import { defineConfig } from 'vitest/config';

// Used only by the mutation test run (`npm run test:mutation`): the money package's own tests,
// in a fixed order, without the other projects.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['packages/money/src/**/*.test.ts'],
    // The SQL cross-check needs a database; mutation runs use the pure tests only.
    exclude: ['**/*.int.test.ts'],
  },
});
