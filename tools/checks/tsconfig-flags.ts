import { z } from 'zod';
import type { CheckFinding, RepoCheck } from './check.ts';

// TS-1: the strict flags are set once in tsconfig.base.json. Every other tsconfig extends it
// and does not set any of them again, so a flag cannot be relaxed quietly.
export const baseConfigPath = 'tsconfig.base.json';
export const requiredFlags = [
  'strict',
  'noUncheckedIndexedAccess',
  'exactOptionalPropertyTypes',
  'noImplicitOverride',
  'noImplicitReturns',
  'noFallthroughCasesInSwitch',
  'erasableSyntaxOnly',
  'verbatimModuleSyntax',
] as const;

const configSchema = z.object({
  extends: z.string().optional(),
  compilerOptions: z.record(z.string(), z.unknown()).optional(),
});
const configFile = /(?:^|\/)tsconfig(?:\.[a-z]+)?\.json$/;

function checkConfig(filePath: string, source: string): readonly CheckFinding[] {
  const config = configSchema.parse(JSON.parse(source));
  const options = config.compilerOptions ?? {};
  const finding = (message: string): CheckFinding => ({ rule: 'TS-1', file: filePath, message });
  if (filePath === baseConfigPath) {
    return requiredFlags
      .filter((flag) => options[flag] !== true)
      .map((flag) => finding(`${flag} is not true`));
  }
  return [
    ...(config.extends?.endsWith(baseConfigPath) === true
      ? []
      : [finding(`does not extend ${baseConfigPath}`)]),
    ...requiredFlags
      .filter((flag) => flag in options)
      .map((flag) => finding(`sets ${flag} again; it belongs in ${baseConfigPath} only`)),
  ];
}

export const checkTsconfigFlags: RepoCheck = (tree) => {
  const configs = [...tree.sources].filter(([filePath]) => configFile.test(filePath));
  const missingBase = tree.sources.has(baseConfigPath)
    ? []
    : [{ rule: 'TS-1', file: baseConfigPath, message: 'the base tsconfig is missing' }];
  return [
    ...missingBase,
    ...configs.flatMap(([filePath, source]) => checkConfig(filePath, source)),
  ];
};
