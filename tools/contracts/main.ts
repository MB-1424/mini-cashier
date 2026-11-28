import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildOpenApi } from '../../packages/contracts/src/openapi.ts';

// Usage: node tools/contracts/main.ts
// Writes packages/contracts/openapi.json from the Zod schemas.
const target = path.join(import.meta.dirname, '..', '..', 'packages', 'contracts', 'openapi.json');
writeFileSync(target, `${JSON.stringify(buildOpenApi(), null, 2)}\n`);
console.log(`wrote ${target}`);
