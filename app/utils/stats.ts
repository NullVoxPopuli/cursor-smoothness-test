export function sorted(values: ArrayLike<number>): Float64Array {
  return Float64Array.from(values).sort();
}

/**
 * Nearest-rank percentile of values that are already sorted.
 * `p` is between 0 and 1.
 */
export function percentile(sortedValues: ArrayLike<number>, p: number): number {
  if (sortedValues.length === 0) return NaN;

  const index = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.round(p * (sortedValues.length - 1))),
  );

  return sortedValues[index] as number;
}

export function median(values: ArrayLike<number>): number {
  return percentile(sorted(values), 0.5);
}

export function mean(values: ArrayLike<number>): number {
  if (values.length === 0) return NaN;

  let sum = 0;

  for (let i = 0; i < values.length; i++) {
    sum += values[i] as number;
  }

  return sum / values.length;
}

export function standardDeviation(values: ArrayLike<number>): number {
  if (values.length === 0) return NaN;

  const avg = mean(values);
  let sum = 0;

  for (let i = 0; i < values.length; i++) {
    const diff = (values[i] as number) - avg;

    sum += diff * diff;
  }

  return Math.sqrt(sum / values.length);
}
