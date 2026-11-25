import { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { readHealth } from './read-health';

// Runs against the local Supabase database (`npm run db:start`).
const localDatabase = new Pool({
  connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
});
// Nothing listens on port 9 (discard), so every connection attempt is refused.
const deadDatabase = new Pool({
  connectionString: 'postgresql://postgres:postgres@127.0.0.1:9/postgres',
  connectionTimeoutMillis: 2_000,
});

afterAll(async () => {
  await localDatabase.end();
  await deadDatabase.end();
});

describe('readHealth', () => {
  it('reports ok with the deployment name and the build commit when the database answers', async () => {
    const health = await readHealth(
      { APP_ENV: 'staging', DATABASE_URL: 'postgresql://unused', VERCEL_GIT_COMMIT_SHA: '3e57539' },
      localDatabase,
    );

    expect(health).toEqual({
      status: 'ok',
      environment: 'staging',
      commit: '3e57539',
      database: 'ok',
    });
  });

  it('reports a null commit when the host does not provide one', async () => {
    const health = await readHealth(
      { APP_ENV: 'local', DATABASE_URL: 'postgresql://unused' },
      localDatabase,
    );

    expect(health.commit).toBeNull();
  });

  it('reports degraded, without any detail of the failure, when the database cannot be reached', async () => {
    const health = await readHealth(
      { APP_ENV: 'local', DATABASE_URL: 'postgresql://unused' },
      deadDatabase,
    );

    expect(health).toEqual({
      status: 'degraded',
      environment: 'local',
      commit: null,
      database: 'unreachable',
    });
  });
});
