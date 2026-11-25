import { execFileSync } from 'node:child_process';

/** Runs git inside the repository and returns its standard output. Throws when git fails. */
export function git(repoRoot: string, args: readonly string[], input = ''): string {
  return execFileSync('git', [...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    input,
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}
