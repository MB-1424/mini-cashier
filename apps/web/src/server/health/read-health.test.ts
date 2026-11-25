import { describe, expect, it } from 'vitest';
import { readHealth } from './read-health';

describe('readHealth', () => {
  it('reports ok with the deployment name and the build commit', () => {
    const health = readHealth({ APP_ENV: 'staging', VERCEL_GIT_COMMIT_SHA: '3e57539' });

    expect(health).toEqual({ status: 'ok', environment: 'staging', commit: '3e57539' });
  });

  it('reports a null commit when the host does not provide one', () => {
    const health = readHealth({ APP_ENV: 'local' });

    expect(health.commit).toBeNull();
  });
});
