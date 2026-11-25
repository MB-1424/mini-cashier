import type { TreeState } from './tree-state.ts';

/** Test support: builds a tree from path → content, with a blob id derived from the content. */
export function treeOf(files: Readonly<Record<string, string>>): TreeState {
  const entries = Object.entries(files);
  return {
    blobs: new Map(entries.map(([filePath, source]) => [filePath, `blob:${source}`])),
    sources: new Map(entries),
  };
}
