import type { RepoCheck } from './check.ts';

// API-10: nothing under /api is cached, and API routes run on the Node runtime only.
const apiFile = /^apps\/web\/src\/app\/api\/.+\.tsx?$/;
const forbidden: readonly (readonly [RegExp, string])[] = [
  [/export\s+const\s+revalidate\b/, 'sets `revalidate`'],
  [/['"]force-static['"]/, 'uses `force-static`'],
  [/['"]use cache['"]/, 'uses the `use cache` directive'],
  [/export\s+const\s+runtime\s*=\s*['"]edge['"]/, 'selects the edge runtime'],
];

export const checkApiCache: RepoCheck = (tree) =>
  [...tree.sources]
    .filter(([filePath]) => apiFile.test(filePath))
    .flatMap(([filePath, source]) =>
      forbidden
        .filter(([pattern]) => pattern.test(source))
        .map(([, what]) => ({ rule: 'API-10', file: filePath, message: `an API file ${what}` })),
    );
