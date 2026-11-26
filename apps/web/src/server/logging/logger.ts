import 'server-only';

// ERR-5: the one logger. One JSON object per line, with a stable event name.
// ERR-6: values under secret-looking keys are never written, and nothing is logged whole.

export type LogLevel = 'info' | 'warn' | 'error';
export type LogFields = Readonly<Record<string, unknown>>;

export interface Logger {
  log(level: LogLevel, event: string, fields?: LogFields): void;
}

const secretKey = /pin|password|token|secret|authorization|cookie|key|certificate|otp/i;
const redacted = '[redacted]';

/** Copies a value for logging: secret-looking keys are blanked, bigints become strings. */
export function redact(value: unknown): unknown {
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (Array.isArray(value)) {
    return value.map(redact);
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [
        key,
        secretKey.test(key) ? redacted : redact(inner),
      ]),
    );
  }
  return value;
}

/** A logger that hands each finished line to `write`. */
export function createLogger(write: (line: string) => void): Logger {
  return {
    log(level, event, fields = {}) {
      write(JSON.stringify({ level, event, ...Object(redact(fields)) }));
    },
  };
}

/** The server's logger: standard output, which the host collects. */
export const logger: Logger = createLogger((line) => {
  process.stdout.write(`${line}\n`);
});
