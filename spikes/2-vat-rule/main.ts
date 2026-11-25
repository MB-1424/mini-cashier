import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { baskets } from './baskets.ts';
import { documentNumber, toSpikeDocument } from './spike-document.ts';
import { candidateRules } from './vat-rules.ts';

// Usage: node spikes/2-vat-rule/main.ts
// Writes one JSON document per candidate rule and basket, plus a credit note that refunds the
// first basket in full, into spikes/2-vat-rule/documents/<rule>/.

const outputRoot = path.join(import.meta.dirname, 'documents');

function write(rule: string, name: string, document: object): void {
  const folder = path.join(outputRoot, rule);
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, `${name}.json`), `${JSON.stringify(document, null, 2)}\n`);
}

let counter = 0;
for (const [ruleName, rule] of Object.entries(candidateRules)) {
  const firstInvoiceCounter = counter + 1;
  for (const [basketName, basket] of Object.entries(baskets)) {
    counter += 1;
    write(
      ruleName,
      basketName,
      toSpikeDocument({ kind: 'invoice', counter, refersTo: null }, rule(basket)),
    );
  }
  counter += 1;
  write(
    ruleName,
    'credit-note-three-at-50',
    toSpikeDocument(
      { kind: 'credit-note', counter, refersTo: documentNumber(firstInvoiceCounter) },
      rule(baskets['three-at-50']),
    ),
  );
}
console.log(`wrote ${String(counter)} documents to ${outputRoot}`);
