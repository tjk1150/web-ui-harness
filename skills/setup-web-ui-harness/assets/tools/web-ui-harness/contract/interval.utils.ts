import type { Intersection, KeyedInterval } from './contract.types.ts';

// A value that suits every interval exists when they all overlap. When they do not, some two of them are disjoint
// (intervals on a line), and naming that pair tells the person which two sizes disagree.
export function intersectIntervals(intervals: readonly KeyedInterval[]): Intersection {
  const min = Math.max(...intervals.map((interval) => interval.min));
  const max = Math.min(...intervals.map((interval) => interval.max));
  if (min <= max) return { ok: true, min, max };
  const highestMin = intervals.reduce((best, interval) => (interval.min > best.min ? interval : best));
  const lowestMax = intervals.reduce((best, interval) => (interval.max < best.max ? interval : best));
  return { ok: false, first: lowestMax.key, second: highestMin.key };
}

export function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step;
}
