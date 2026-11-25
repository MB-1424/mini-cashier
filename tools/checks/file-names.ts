import type { RepoCheck } from './check.ts';

// CODE-2: the file name states the job. Catch-all names hide what a file does.
const catchAllName = /(?:^|\/)(?:utils?|helpers?|common|misc|shared)(?:\.[a-z0-9.]+)?(?:\/|$)/i;
const sourceFile = /\.(?:ts|tsx|mjs|php|kt|sql)$/;

export const checkFileNames: RepoCheck = (tree) =>
  [...tree.blobs.keys()]
    .filter((filePath) => sourceFile.test(filePath) && catchAllName.test(filePath))
    .map((filePath) => ({
      rule: 'CODE-2',
      file: filePath,
      message: 'catch-all file or folder name (utils, helpers, common, misc, shared)',
    }));
