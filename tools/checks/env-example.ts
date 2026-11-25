import type { CheckFinding, RepoCheck } from './check.ts';

// CLAUDE.md section 2 item 8: `.env.example` lists every variable name, with no values.
// The names are compared with the schema in the one env module (SEC-1).
export const envModulePath = 'apps/web/src/server/env.ts';
export const envExamplePath = '.env.example';

function schemaNames(envModule: string): readonly string[] {
  return [...envModule.matchAll(/^\s*([A-Z][A-Z0-9_]*):\s*z\b/gm)].map((match) => match[1] ?? '');
}

function exampleEntries(example: string): readonly (readonly [string, string])[] {
  return [...example.matchAll(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/gm)].map((match) => [
    match[1] ?? '',
    match[2] ?? '',
  ]);
}

export const checkEnvExample: RepoCheck = (tree) => {
  const declared = schemaNames(tree.sources.get(envModulePath) ?? '');
  const entries = exampleEntries(tree.sources.get(envExamplePath) ?? '');
  const listed = entries.map(([name]) => name);
  const finding = (message: string): CheckFinding => ({
    rule: 'SEC-1',
    file: envExamplePath,
    message,
  });
  return [
    ...declared
      .filter((name) => !listed.includes(name))
      .map((name) => finding(`${name} is read by the env module but is not listed`)),
    ...listed
      .filter((name) => !declared.includes(name))
      .map((name) => finding(`${name} is listed but the env module does not read it`)),
    ...entries
      .filter(([, value]) => value.trim() !== '')
      .map(([name]) => finding(`${name} has a value; the example file holds names only`)),
  ];
};
