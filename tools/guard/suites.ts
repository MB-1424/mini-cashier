// Which files are tests, how many tests each holds, and what a skipped test looks like.
// The guard check (plan C4) compares these between `main` and the branch.

export const suites = ['vitest', 'playwright', 'pgtap', 'phpunit', 'android'] as const;
export type Suite = (typeof suites)[number];

const suitePaths: Readonly<Record<Suite, RegExp>> = {
  vitest: /\.test\.tsx?$/,
  playwright: /\.spec\.ts$/,
  pgtap: /^supabase\/tests\/.+\.sql$/,
  phpunit: /^services\/zatca-signer\/tests\/.+Test\.php$/,
  android: /^(?:apps\/android|spikes)\/.+\/src\/(?:test|androidTest)\/.+\.kt$/,
};

/** One match is one test, except pgTAP where the planned number is read from the file. */
const testDeclarations: Readonly<Record<Suite, RegExp>> = {
  vitest: /^\s*(?:it|test)(?:\.(?:each|for)\b[^\n]*?)?\s*\(/gm,
  playwright: /^\s*test\s*\(/gm,
  pgtap: /select\s+plan\s*\(\s*(\d+)\s*\)/gi,
  phpunit: /#\[Test\]|public\s+function\s+test\w*\s*\(/g,
  android: /^\s*@Test\b/gm,
};

const typescriptSkips = [
  /\b(?:it|test|describe|suite|bench)\s*\.\s*(?:skip|only|todo|fails|fail|skipIf|runIf|fixme)\b/g,
  /\b(?:xit|xtest|xdescribe|fit|fdescribe)\s*\(/g,
];

/** Markers that switch a test off, focus one test, or mark it as not yet written. */
const skipMarkers: Readonly<Record<Suite, readonly RegExp[]>> = {
  vitest: typescriptSkips,
  playwright: typescriptSkips,
  pgtap: [/\b(?:skip|todo|todo_start)\s*\(/gi],
  phpunit: [/\bmarkTest(?:Skipped|Incomplete)\s*\(/g, /#\[\s*Requires\w+/g],
  android: [/@(?:Ignore|Disabled)\b/g, /\bassume\w*\s*\(/gi],
};

export function suiteOf(filePath: string): Suite | undefined {
  return suites.find((suite) => suitePaths[suite].test(filePath));
}

export function isMigration(filePath: string): boolean {
  return filePath.startsWith('supabase/migrations/');
}

export function isGolden(filePath: string): boolean {
  return filePath.startsWith('tests/golden/');
}

export function countTests(suite: Suite, source: string): number {
  const matches = [...source.matchAll(testDeclarations[suite])];
  if (suite !== 'pgtap') {
    return matches.length;
  }
  return matches.reduce((total, match) => total + Number(match[1] ?? '0'), 0);
}

/** Returns the text of every skip or focus marker found in a test file. */
export function findSkipMarkers(suite: Suite, source: string): readonly string[] {
  return skipMarkers[suite].flatMap((pattern) =>
    [...source.matchAll(pattern)].map((match) => match[0].trim()),
  );
}
