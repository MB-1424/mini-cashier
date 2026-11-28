import 'server-only';

// TS-8: the one place that reads a clock. Business time (issue time, session expiry) always
// comes from the database; this clock only measures how long a request took.
export interface Clock {
  monotonicMs(): number;
}

export const systemClock: Clock = { monotonicMs: () => performance.now() };
