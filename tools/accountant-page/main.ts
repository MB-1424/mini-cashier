import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { readGolden } from './read-golden.ts';
import { renderAccountantPage } from './render.ts';

// Usage: node tools/accountant-page/main.ts
// Writes docs/accountant/reference-figures-ar.html from the golden files.

const repoRoot = path.join(import.meta.dirname, '..', '..');
const target = path.join(repoRoot, 'docs', 'accountant', 'reference-figures-ar.html');
writeFileSync(
  target,
  renderAccountantPage(readGolden(repoRoot, 'baskets'), readGolden(repoRoot, 'refunds')),
);
console.log(`wrote ${target}`);
