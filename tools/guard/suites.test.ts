import { describe, expect, it } from 'vitest';
import { countTests, findSkipMarkers, suiteOf } from './suites.ts';

// Markers are assembled from parts so that this file does not itself contain one.
const dot = (object: string, property: string): string => `${object}.${property}`;
const glue = (...parts: readonly string[]): string => parts.join('');

describe('suiteOf', () => {
  it.each([
    ['apps/web/src/server/env.test.ts', 'vitest'],
    ['apps/web/e2e/home.spec.ts', 'playwright'],
    ['supabase/tests/database/rules.test.sql', 'pgtap'],
    ['services/zatca-signer/tests/Health/HealthHandlerTest.php', 'phpunit'],
    ['apps/android/app/src/test/kotlin/ReceiptTest.kt', 'android'],
    ['apps/android/app/src/androidTest/kotlin/FlowTest.kt', 'android'],
    ['spikes/4-hello-receipt/app/src/test/kotlin/QrMatrixTest.kt', 'android'],
  ])('classifies %s as %s', (filePath, suite) => {
    expect(suiteOf(filePath)).toBe(suite);
  });

  it('does not treat production code as a test', () => {
    expect(suiteOf('apps/web/src/server/env.ts')).toBeUndefined();
  });
});

describe('countTests', () => {
  it('counts Vitest tests, including a parameterised one', () => {
    const source =
      "it('a', () => {});\n  test('b', () => {});\nit.each([1, 2])('c %i', () => {});\n";

    expect(countTests('vitest', source)).toBe(3);
  });

  it('counts Playwright tests', () => {
    expect(
      countTests('playwright', "test('a', async () => {});\ntest('b', async () => {});\n"),
    ).toBe(2);
  });

  it('reads the planned number of pgTAP assertions', () => {
    expect(countTests('pgtap', 'begin;\nselect plan(12);\nselect ok(true);\n')).toBe(12);
  });

  it('counts PHPUnit tests declared with the Test attribute', () => {
    const source =
      '#[Test]\npublic function reportsOk(): void {}\n#[Test]\npublic function b(): void {}\n';

    expect(countTests('phpunit', source)).toBe(2);
  });

  it('counts Kotlin tests', () => {
    expect(countTests('android', '    @Test\n    fun prints() {}\n')).toBe(1);
  });
});

describe('findSkipMarkers', () => {
  it.each([
    ['vitest', `${dot('it', 'skip')}('a', () => {});`],
    ['vitest', `${dot('describe', 'only')}('a', () => {});`],
    ['vitest', `${dot('it', 'todo')}('a');`],
    ['vitest', glue('x', "it('a', () => {});")],
    ['playwright', `${dot('test', 'fixme')}('a', async () => {});`],
    ['playwright', `${dot('test.describe', 'skip')}('a', () => {});`],
    ['pgtap', glue('select sk', "ip('not now', 2);")],
    ['pgtap', glue('select to', "do_start('later');")],
    ['phpunit', glue('$this->markTest', "Skipped('later');")],
    ['phpunit', glue('$this->markTest', 'Incomplete();')],
    ['android', glue('@', 'Ignore\n@Test fun a() {}')],
    ['android', glue('@', 'Disabled("later")')],
  ] as const)('finds the marker in a %s file: %s', (suite, source) => {
    expect(findSkipMarkers(suite, source)).toHaveLength(1);
  });

  it('finds nothing in an ordinary test', () => {
    expect(findSkipMarkers('vitest', "it('skips nothing', () => {});\n")).toEqual([]);
  });
});
