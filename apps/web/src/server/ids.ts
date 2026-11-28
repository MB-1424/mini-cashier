import 'server-only';
import { randomUUID } from 'node:crypto';

// TS-8: the one place that makes ids. Tests may pass their own generator.
export interface IdGenerator {
  uuid(): string;
}

export const systemIds: IdGenerator = { uuid: () => randomUUID() };
