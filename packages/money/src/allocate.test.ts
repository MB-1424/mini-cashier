import { describe, expect, it } from 'vitest';
import { allocate, allocatedSlice } from './allocate.ts';
import { halalas } from './halalas.ts';

describe('allocate (MON-8)', () => {
  it('splits 130.43 over three equal units without losing a halala', () => {
    expect(allocate(halalas(13_043n), [1n, 1n, 1n])).toEqual([4348n, 4347n, 4348n]);
  });

  it('gives each part its proportional share', () => {
    expect(allocate(halalas(1000n), [1n, 3n])).toEqual([250n, 750n]);
  });

  it('gives a zero weight nothing', () => {
    expect(allocate(halalas(13_043n), [0n, 3n, 0n])).toEqual([0n, 13_043n, 0n]);
  });

  it('gives the same parts however the earlier weights are grouped', () => {
    const [, second] = allocate(halalas(13_043n), [1n, 1n, 1n]);
    const [, alsoSecond] = allocate(halalas(13_043n), [1n, 1n, 1n, 0n]);

    expect(second).toBe(alsoSecond);
  });

  it('splits zero into zeros', () => {
    expect(allocate(halalas(0n), [2n, 5n])).toEqual([0n, 0n]);
  });

  it('refuses a negative weight', () => {
    expect(() => allocate(halalas(100n), [1n, -1n])).toThrow('cannot be negative');
  });

  it('refuses an empty list of weights: nothing to split by', () => {
    expect(() => allocate(halalas(100n), [])).toThrow('at least one positive weight');
  });

  it('refuses weights that are all zero', () => {
    expect(() => allocate(halalas(100n), [0n, 0n])).toThrow('at least one positive weight');
  });

  it('gives a slice in the middle the same amount as the matching part', () => {
    expect(allocatedSlice(halalas(13_043n), 1n, 1n, 3n)).toBe(4347n);
  });

  it('gives a slice of several units the sum of their parts', () => {
    expect(allocatedSlice(halalas(13_043n), 1n, 2n, 3n)).toBe(8695n);
  });
});
