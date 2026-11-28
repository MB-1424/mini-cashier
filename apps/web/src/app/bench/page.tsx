import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { getEnv } from '@/server/env';
import { isBenchEnabled } from '@/server/routes/bench-routes';
import { BenchClient } from './bench-client';

export const dynamic = 'force-dynamic';

/** The staging test bench (plan F, Step 2). It does not exist in production. */
export default function BenchPage(): ReactNode {
  if (!isBenchEnabled(getEnv())) {
    notFound();
  }
  return <BenchClient />;
}
