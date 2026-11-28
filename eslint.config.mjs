// ESLint flat config for all TypeScript in the repository.
// Each block cites the rule id from docs/CODING_STANDARDS.md that it enforces.
// Inline `eslint-disable` comments are switched off (TS-3): an exception is made here, in one
// auditable place, with a comment that says why.
import js from '@eslint/js';
import vitest from '@vitest/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Syntax bans, keyed so that a file group can be exempted from exactly one of them. */
const syntaxBans = {
  enum: {
    selector: 'TSEnumDeclaration',
    message: 'TS-4: no enum. Use a string-literal union or an `as const` object.',
  },
  parseFloat: {
    selector:
      "CallExpression[callee.name='parseFloat'], MemberExpression[property.name='parseFloat']",
    message: 'MON-1: no float parsing. Amounts are integer halalas.',
  },
  toFixed: {
    selector: "MemberExpression[property.name='toFixed']",
    message: 'MON-1: no toFixed. Format amounts with the fixed-format function (MON-11).',
  },
  mathRound: {
    selector: "MemberExpression[object.name='Math'][property.name=/^(round|floor|ceil|trunc)$/]",
    message: 'MON-1, MON-4: no float rounding. Rounding lives in packages/money only.',
  },
  mathRandom: {
    selector: "MemberExpression[object.name='Math'][property.name='random']",
    message: 'SEC-4: no Math.random. Use the platform crypto API.',
  },
  processEnv: {
    selector: "MemberExpression[object.name='process'][property.name='env']",
    message: 'SEC-1: read environment variables only in apps/web/src/server/env.ts.',
  },
  newDate: {
    selector: "NewExpression[callee.name='Date'], CallExpression[callee.name='Date']",
    message: 'TS-8: no ambient clock. Take time from the injected Clock or the database.',
  },
  dateNow: {
    selector: "MemberExpression[object.name='Date'][property.name='now']",
    message: 'TS-8: no ambient clock. Take time from the injected Clock or the database.',
  },
  randomUuid: {
    selector:
      "CallExpression[callee.name='randomUUID'], MemberExpression[property.name='randomUUID']",
    message: 'TS-8: no ambient ids. Take ids from the injected IdGenerator.',
  },
  moneyArithmetic: {
    selector:
      'BinaryExpression[operator=/^(\\+|-|\\*|\\/|%|\\*\\*)$/] > :matches(Identifier[name=/Halalas$/], MemberExpression[property.name=/Halalas$/]), AssignmentExpression[operator=/^(\\+=|-=|\\*=|\\/=|%=)$/] > :matches(Identifier[name=/Halalas$/], MemberExpression[property.name=/Halalas$/])',
    message: 'MON-2: no arithmetic on an amount outside packages/money. Call the money package.',
  },
  dangerousHtml: {
    selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    message: 'SEC-9: no dangerouslySetInnerHTML.',
  },
};

/**
 * @param {ReadonlyArray<keyof typeof syntaxBans>} exempt bans this file group may ignore
 * @returns {import('eslint').Linter.RuleEntry}
 */
function restrictedSyntax(exempt = []) {
  const active = Object.entries(syntaxBans)
    .filter(([name]) => !exempt.some((exemptName) => exemptName === name))
    .map(([, ban]) => ban);
  return ['error', ...active];
}

const testFiles = ['**/*.test.ts', '**/*.test.tsx'];
const e2eFiles = ['apps/web/e2e/**/*.ts'];

export default defineConfig(
  globalIgnores([
    '**/node_modules/',
    '**/.next/',
    '**/coverage/',
    '**/playwright-report/',
    '**/test-results/',
    '**/next-env.d.ts',
    // Build output of the Gradle and Composer projects.
    '**/build/',
    '**/.gradle/',
    '**/vendor/',
    '.stryker-tmp/',
    // Not TypeScript: each has its own toolchain (see the per-folder CLAUDE.md files).
    'apps/android/',
    'services/',
    'supabase/',
  ]),

  {
    linterOptions: {
      // TS-3: no inline disables at all; exceptions are declared in this file.
      noInlineConfig: true,
      reportUnusedDisableDirectives: 'error',
    },
  },

  js.configs.recommended,
  tseslint.configs.strictTypeChecked, // TS-2
  tseslint.configs.stylisticTypeChecked, // TS-2

  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // TS-2: in no preset, enabled by hand.
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { requireDefaultForNonUnion: true },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      // TS-3: `as` is allowed only in the boundary parse layer (none exists yet). `as const` stays legal.
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      // TS-9
      '@typescript-eslint/prefer-readonly': 'error',
      'no-param-reassign': ['error', { props: true }],
      // TS-7: named exports only. Files where a tool requires a default export are exempted below.
      'no-restricted-exports': [
        'error',
        {
          restrictDefaultExports: {
            direct: true,
            named: true,
            defaultFrom: true,
            namedFrom: true,
            namespaceFrom: true,
          },
        },
      ],
      // MON-1, SEC-1, SEC-4, SEC-9, TS-4, TS-8
      'no-restricted-syntax': restrictedSyntax(),
      // ERR-5: one logger; no console in server code.
      'no-console': 'error',
      // CODE-3: no TODO or FIXME left behind.
      'no-warning-comments': ['error', { terms: ['todo', 'fixme', 'xxx', 'hack'] }],
      // CODE-2: size and complexity thresholds (recorded in docs/DECISIONS.md, D-3).
      complexity: ['error', 10],
      'max-depth': ['error', 3],
      'max-params': ['error', 4],
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      // General safety.
      eqeqeq: ['error', 'always'],
      curly: ['error', 'all'],
      'no-eval': 'error',
      'no-new-func': 'error',
      'no-implicit-coercion': 'error',
    },
  },

  {
    // SEC-1: the one module that may read process.env.
    files: ['apps/web/src/server/env.ts'],
    rules: { 'no-restricted-syntax': restrictedSyntax(['processEnv']) },
  },

  {
    // TS-8: the one module that makes ids, and the bench's browser helper, which makes an
    // Idempotency-Key per action as a handheld does.
    files: ['apps/web/src/server/ids.ts', 'apps/web/src/app/bench/bench-api.ts'],
    rules: { 'no-restricted-syntax': restrictedSyntax(['randomUuid']) },
  },

  {
    // Command-line entry points of the repository checks print their report to the terminal.
    files: ['tools/**/main.ts', 'spikes/**/main.ts'],
    rules: { 'no-console': 'off' },
  },

  {
    // MON-2: the money package is where amount arithmetic lives. The Step 1 spikes are kept as
    // a record and did their own arithmetic before the package existed.
    files: ['packages/money/**/*.ts', 'spikes/**/*.ts'],
    rules: { 'no-restricted-syntax': restrictedSyntax(['moneyArithmetic']) },
  },

  {
    // TS-3 exemption: a brand can only be applied with `as`. These three files are the brand
    // constructors (MON-6); each validates the value before it brands it.
    files: ['packages/money/src/{halalas,quantity,basis-points}.ts'],
    rules: { '@typescript-eslint/consistent-type-assertions': 'off' },
  },

  {
    // CODE-1: shared packages import nothing from the app.
    files: ['packages/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/apps/**', '@mini-cashier/web', '@mini-cashier/web/**', 'next', 'next/**'],
              message: 'CODE-1: packages are pure and import nothing from the app.',
            },
          ],
        },
      ],
    },
  },

  {
    // TS-7 exemption: these tools load the file through its default export.
    files: [
      'apps/web/src/app/**/{page,layout,loading,error,not-found,global-error,template,default}.tsx',
      'apps/web/next.config.ts',
      'apps/web/playwright.config.ts',
      'vitest.config.ts',
      'packages/money/vitest.mutation.config.ts',
    ],
    rules: { 'no-restricted-exports': 'off' },
  },

  {
    // TST-11: tests follow the production rules, plus the test rules below.
    files: testFiles,
    plugins: { vitest },
    rules: {
      ...vitest.configs.recommended.rules,
      // TST-1
      'vitest/no-focused-tests': ['error', { fixable: false }],
      'vitest/no-disabled-tests': 'error',
      'vitest/no-commented-out-tests': 'error',
      // TST-4
      'vitest/expect-expect': 'error',
      'vitest/no-conditional-in-test': 'error',
      'vitest/no-conditional-tests': 'error',
      'vitest/no-conditional-expect': 'error',
      'vitest/no-standalone-expect': 'error',
      'vitest/no-identical-title': 'error',
      'vitest/valid-title': 'error',
      'vitest/valid-expect': 'error',
      'vitest/consistent-test-it': ['error', { fn: 'it', withinDescribe: 'it' }],
      // TST-5: fakes exist only at declared seams; no module mocks.
      'vitest/no-restricted-vi-methods': [
        'error',
        {
          mock: 'TST-5: no module mocks. Use a fake at a declared seam.',
          doMock: 'TST-5: no module mocks. Use a fake at a declared seam.',
          importMock: 'TST-5: no module mocks. Use a fake at a declared seam.',
        },
      ],
      // TST-7: no sleeps; poll a condition with `expect.poll` or `vi.waitFor`.
      'no-restricted-globals': [
        'error',
        { name: 'setTimeout', message: 'TST-7: no sleep-based waiting in tests.' },
        { name: 'setInterval', message: 'TST-7: no sleep-based waiting in tests.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'node:timers/promises', message: 'TST-7: no sleep-based waiting in tests.' },
            { name: 'timers/promises', message: 'TST-7: no sleep-based waiting in tests.' },
          ],
        },
      ],
      // A `describe` block is long by nature; each test body stays small (TST-4).
      'max-lines-per-function': 'off',
    },
  },

  {
    // End-to-end tests (Playwright). TST-1 and TST-7 apply here too.
    files: e2eFiles,
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'test', property: 'only', message: 'TST-1: no focused tests.' },
        { object: 'test', property: 'skip', message: 'TST-1: no skipped tests.' },
        { object: 'test', property: 'fixme', message: 'TST-1: no skipped tests.' },
        { object: 'test', property: 'fail', message: 'TST-1: no expected-failure tests.' },
        { object: 'page', property: 'waitForTimeout', message: 'TST-7: no sleeps.' },
      ],
      // Playwright requires an empty object pattern when a test uses no fixture.
      'no-empty-pattern': 'off',
    },
  },

  {
    // The config file itself is plain JavaScript and is not part of a TypeScript project.
    files: ['**/*.mjs'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
);
