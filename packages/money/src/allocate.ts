import { divideHalfUp } from './divide-half-up.ts';
import { halalas, type Halalas } from './halalas.ts';

/**
 * The part of `total` that belongs to one slice of the weights: the rounded share up to the
 * end of the slice, minus the rounded share before it. Slices that follow one another always
 * add up exactly, so no halala is lost or invented (MON-8).
 */
export function allocatedSlice(
  total: Halalas,
  weightBefore: bigint,
  weight: bigint,
  weightSum: bigint,
): Halalas {
  return halalas(
    divideHalfUp(total * (weightBefore + weight), weightSum) -
      divideHalfUp(total * weightBefore, weightSum),
  );
}

/**
 * Splits an amount in proportion to the weights so that the parts always sum to the total
 * (MON-8). The result depends only on the inputs and their order.
 * Weights are non-negative and at least one is positive.
 */
export function allocate(total: Halalas, weights: readonly bigint[]): readonly Halalas[] {
  if (weights.some((weight) => weight < 0n)) {
    throw new RangeError('an allocation weight cannot be negative');
  }
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0n);
  if (weightSum === 0n) {
    throw new RangeError('an allocation needs at least one positive weight');
  }
  let weightBefore = 0n;
  return weights.map((weight) => {
    const part = allocatedSlice(total, weightBefore, weight, weightSum);
    weightBefore += weight;
    return part;
  });
}
