import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { git } from './git.ts';
import { readTreeAtRef, readWorkingTree } from './tree-state.ts';

// These tests use a real, temporary git repository.
let repoRoot = '';

function write(filePath: string, content: string): void {
  mkdirSync(path.dirname(path.join(repoRoot, filePath)), { recursive: true });
  writeFileSync(path.join(repoRoot, filePath), content);
}

const all = (): boolean => true;

beforeEach(() => {
  repoRoot = mkdtempSync(path.join(tmpdir(), 'tree-state-'));
  git(repoRoot, ['init', '--quiet', '--initial-branch=main']);
  git(repoRoot, ['config', 'user.name', 'Test']);
  git(repoRoot, ['config', 'user.email', 'test@example.invalid']);
  git(repoRoot, ['config', 'commit.gpgsign', 'false']);
  write('.gitignore', 'ignored/\n');
  write('kept/a.txt', 'first\n');
  git(repoRoot, ['add', '.']);
  git(repoRoot, ['commit', '--quiet', '-m', 'first']);
});

afterEach(() => {
  rmSync(repoRoot, { recursive: true, force: true });
});

describe('readTreeAtRef', () => {
  it('lists the committed files and reads the requested ones', () => {
    const state = readTreeAtRef(repoRoot, 'HEAD', (filePath) => filePath === 'kept/a.txt');

    expect([...state.blobs.keys()].sort()).toEqual(['.gitignore', 'kept/a.txt']);
    expect([...state.sources]).toEqual([['kept/a.txt', 'first\n']]);
  });

  it('does not see changes that are not committed', () => {
    write('kept/a.txt', 'second\n');

    const state = readTreeAtRef(repoRoot, 'HEAD', all);

    expect(state.sources.get('kept/a.txt')).toBe('first\n');
  });
});

describe('readWorkingTree', () => {
  it('sees an edited file, a new file and no ignored file', () => {
    write('kept/a.txt', 'second\n');
    write('kept/new.txt', 'new\n');
    write('ignored/secret.txt', 'hidden\n');

    const state = readWorkingTree(repoRoot, all);

    expect([...state.sources.keys()].sort()).toEqual(['.gitignore', 'kept/a.txt', 'kept/new.txt']);
    expect(state.sources.get('kept/a.txt')).toBe('second\n');
  });

  it('leaves out a tracked file that was deleted from disk', () => {
    rmSync(path.join(repoRoot, 'kept/a.txt'));

    const state = readWorkingTree(repoRoot, all);

    expect(state.blobs.has('kept/a.txt')).toBe(false);
  });

  it('gives an unchanged file the same blob id as the commit', () => {
    const committed = readTreeAtRef(repoRoot, 'HEAD', all);

    const working = readWorkingTree(repoRoot, all);

    expect(working.blobs.get('kept/a.txt')).toBe(committed.blobs.get('kept/a.txt'));
  });
});
