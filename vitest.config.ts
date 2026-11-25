import path from 'node:path';
import { defineConfig } from 'vitest/config';

const webSource = path.join(import.meta.dirname, 'apps', 'web', 'src');

export default defineConfig({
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
  test: {
    environment: 'node',
    allowOnly: false, // TST-1
    passWithNoTests: false,
    sequence: { shuffle: true }, // TST-6: no test depends on order
    include: ['tools/**/*.test.ts', 'apps/web/src/**/*.test.ts', 'packages/**/*.test.ts'],
  },
});
