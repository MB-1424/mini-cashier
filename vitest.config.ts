import path from 'node:path';
import { defineConfig } from 'vitest/config';

const webSource = path.join(import.meta.dirname, 'apps', 'web', 'src');
const integrationTests = ['**/*.int.test.ts'];

const shared = {
  resolve: {
    alias: { '@': webSource },
  },
  ssr: {
    resolve: {
      // Server modules start with `import 'server-only'`; tests load them as the server does.
      conditions: ['react-server'],
      externalConditions: ['react-server'],
    },
  },
};

export default defineConfig({
  test: {
    allowOnly: false, // TST-1
    passWithNoTests: false,
    coverage: {
      // TST-8, TST-12: coverage is measured for the money package only; it must be complete.
      provider: 'v8',
      include: ['packages/money/src/**/*.ts'],
      exclude: ['**/*.test.ts', 'packages/money/src/index.ts'],
      thresholds: { branches: 100, functions: 100, lines: 100, statements: 100 },
      reporter: ['text'],
    },
    projects: [
      {
        ...shared,
        test: {
          name: 'unit',
          environment: 'node',
          sequence: { shuffle: true }, // TST-6: no test depends on order
          include: [
            'tools/**/*.test.ts',
            'apps/web/src/**/*.test.ts',
            'packages/**/*.test.ts',
            'spikes/**/*.test.ts',
          ],
          exclude: integrationTests,
        },
      },
      {
        ...shared,
        test: {
          // Needs the local database: `npm run db:start`.
          name: 'integration',
          environment: 'node',
          sequence: { shuffle: true },
          include: [
            'apps/web/src/**/*.int.test.ts',
            'packages/**/*.int.test.ts',
            'spikes/**/*.int.test.ts',
          ],
          // One database is shared, so integration files run one after another.
          fileParallelism: false,
          testTimeout: 30_000,
        },
      },
    ],
  },
});
