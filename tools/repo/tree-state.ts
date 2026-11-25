import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { git } from './git.ts';

/**
 * The files of one version of the repository.
 * `blobs` maps each path to its git blob id, so two versions can be compared byte for byte.
 * `sources` holds the text of the files a caller asked to read.
 */
export interface TreeState {
  readonly blobs: ReadonlyMap<string, string>;
  readonly sources: ReadonlyMap<string, string>;
}

export type PathFilter = (filePath: string) => boolean;

function splitNul(listing: string): readonly string[] {
  return listing.split('\0').filter((entry) => entry !== '');
}

/** Reads the committed files at a git ref (a branch, a tag or a commit id). */
export function readTreeAtRef(repoRoot: string, ref: string, wantsSource: PathFilter): TreeState {
  const blobs = new Map<string, string>();
  const sources = new Map<string, string>();
  for (const entry of splitNul(git(repoRoot, ['ls-tree', '-r', '-z', ref]))) {
    const match = /^\d+ blob ([0-9a-f]+)\t(.+)$/s.exec(entry);
    const blobId = match?.[1];
    const filePath = match?.[2];
    if (blobId === undefined || filePath === undefined) {
      continue;
    }
    blobs.set(filePath, blobId);
    if (wantsSource(filePath)) {
      sources.set(filePath, git(repoRoot, ['cat-file', 'blob', blobId]));
    }
  }
  return { blobs, sources };
}

/** Reads the files on disk that git tracks or would track (ignored files are left out). */
export function readWorkingTree(repoRoot: string, wantsSource: PathFilter): TreeState {
  const listed = splitNul(
    git(repoRoot, ['ls-files', '--cached', '--others', '--exclude-standard', '-z']),
  );
  const present = [...new Set(listed)].filter((filePath) => {
    const absolute = path.join(repoRoot, filePath);
    return existsSync(absolute) && statSync(absolute).isFile();
  });
  const blobs = new Map<string, string>();
  const sources = new Map<string, string>();
  if (present.length === 0) {
    return { blobs, sources };
  }
  const blobIds = git(repoRoot, ['hash-object', '--stdin-paths'], `${present.join('\n')}\n`)
    .trim()
    .split('\n');
  present.forEach((filePath, index) => {
    blobs.set(filePath, blobIds[index] ?? '');
    if (wantsSource(filePath)) {
      sources.set(filePath, readFileSync(path.join(repoRoot, filePath), 'utf8'));
    }
  });
  return { blobs, sources };
}
