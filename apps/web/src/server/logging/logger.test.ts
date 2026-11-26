import { describe, expect, it } from 'vitest';
import { createLogger, redact } from './logger';

function captured(): { readonly lines: string[]; readonly write: (line: string) => void } {
  const lines: string[] = [];
  return { lines, write: (line) => lines.push(line) };
}

describe('redact (ERR-6)', () => {
  it.each([
    'pin',
    'newPin',
    'password',
    'deviceToken',
    'clientSecret',
    'Authorization',
    'cookie',
    'apiKey',
    'certificate',
    'otp',
  ])('blanks the value under the key "%s"', (key) => {
    expect(redact({ [key]: 'sensitive-value' })).toEqual({ [key]: '[redacted]' });
  });

  it('blanks secret-looking keys at any depth, also inside lists', () => {
    const input = { request: { headers: [{ authorization: 'Bearer abc' }] }, status: 401 };

    expect(redact(input)).toEqual({
      request: { headers: [{ authorization: '[redacted]' }] },
      status: 401,
    });
  });

  it('keeps ordinary fields as they are', () => {
    expect(redact({ route: '/api/health', status: 200, durationMs: 12, ok: true })).toEqual({
      route: '/api/health',
      status: 200,
      durationMs: 12,
      ok: true,
    });
  });

  it('writes an amount held as a bigint as digits', () => {
    expect(redact({ totalHalalas: 15_000n })).toEqual({ totalHalalas: '15000' });
  });
});

describe('createLogger (ERR-5)', () => {
  it('writes one JSON object per event, with the level and the event name', () => {
    const sink = captured();

    createLogger(sink.write).log('info', 'health.checked', { status: 200 });

    expect(sink.lines).toEqual(['{"level":"info","event":"health.checked","status":200}']);
  });

  it('never writes a secret, even when a caller passes one', () => {
    const sink = captured();

    createLogger(sink.write).log('error', 'signin.failed', { userCode: '1001', pin: '4821' });

    expect(sink.lines.join('')).not.toContain('4821');
  });

  it('writes an event without fields', () => {
    const sink = captured();

    createLogger(sink.write).log('warn', 'pool.busy');

    expect(sink.lines).toEqual(['{"level":"warn","event":"pool.busy"}']);
  });
});
