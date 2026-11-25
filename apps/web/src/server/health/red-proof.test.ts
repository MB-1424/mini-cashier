import { expect, it } from 'vitest';

// Step 1 proof: a deliberately failing test must turn CI red. Removed by the next commit.
it('deliberately fails to prove that CI turns red', () => {
  expect(1 + 1).toBe(3);
});
