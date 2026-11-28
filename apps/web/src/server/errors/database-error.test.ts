import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { errorCatalogue } from './catalogue';
import { databaseErrorCodes, errorCodeForDatabaseError } from './database-error';

// ERR-4: every business error the database can raise maps to a catalogue entry.
const migrations = path.join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  '..',
  'supabase',
  'migrations',
);
const raised = [
  ...new Set(
    readdirSync(migrations)
      .map((file) => readFileSync(path.join(migrations, file), 'utf8'))
      .flatMap((sql) => [...sql.matchAll(/errcode = '(MC\d{3})'/g)].map((match) => match[1] ?? '')),
  ),
].sort();
const businessCodes = raised.filter((code) => code >= 'MC020');

describe('database error translation (ERR-4)', () => {
  it('finds the codes the migrations raise', () => {
    expect(businessCodes.length).toBeGreaterThan(10);
  });

  it.each(businessCodes)('maps %s to a catalogue entry', (code) => {
    expect(databaseErrorCodes[code]).toBeDefined();
  });

  it.each(['MC001', 'MC010', 'MC013', 'MC017'])(
    'treats the integrity error %s as a bug',
    (code) => {
      expect(errorCodeForDatabaseError({ code })).toBe('INTERNAL');
    },
  );

  it.each(['55P03', '57014', '40001', '40P01'])('treats %s as busy, worth repeating', (code) => {
    expect(errorCatalogue[errorCodeForDatabaseError({ code })].retryable).toBe(true);
  });

  it('treats an error that is not from the database as a bug', () => {
    expect(errorCodeForDatabaseError(new Error('boom'))).toBe('INTERNAL');
  });
});

describe('the error catalogue (ERR-1)', () => {
  it('gives every code an HTTP error status, a title and an Arabic message', () => {
    const entries = Object.values(errorCatalogue);

    expect(
      entries.every(
        (entry) => entry.status >= 400 && entry.title.length > 0 && /[؀-ۿ]/.test(entry.messageAr),
      ),
    ).toBe(true);
  });
});
