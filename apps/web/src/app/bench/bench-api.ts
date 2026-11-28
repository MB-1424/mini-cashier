// Small helpers of the staging test bench (browser side).

export interface Reply {
  readonly title: string;
  readonly status: number;
  readonly json: unknown;
}

export type Show = (reply: Reply) => void;

/** A new Idempotency-Key, made once per user action, as a handheld does (outcome O4). */
export function newRequestKey(): string {
  return crypto.randomUUID();
}

/** Prints halalas as riyals with two decimals, with string operations only (MON-11, MON-12). */
export function riyals(halalas: number): string {
  const digits = String(halalas < 0 ? -halalas : halalas).padStart(3, '0');
  return `${halalas < 0 ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/** A string field of a JSON reply, or an empty string. */
export function textField(json: unknown, key: string): string {
  if (typeof json !== 'object' || json === null || !(key in json)) {
    return '';
  }
  const value: unknown = Object.entries(json).find(([name]) => name === key)?.[1];
  return typeof value === 'string' ? value : '';
}

export async function send(
  title: string,
  path: string,
  init: {
    readonly method: string;
    readonly headers?: Readonly<Record<string, string>>;
    readonly body?: unknown;
  },
): Promise<Reply> {
  const response = await fetch(path, {
    method: init.method,
    headers: {
      ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...init.headers,
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  const text = await response.text();
  return { title, status: response.status, json: text === '' ? null : JSON.parse(text) };
}
