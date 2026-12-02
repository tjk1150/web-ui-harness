import { colorsMatch, formatPx, lengthsMatch, normalizeFontFamily } from '../render.utils.ts';

// One comparer per kind of property (strategy, architecture 4): how two values of that kind are judged equal and shown.
export interface PropertyComparer<Value> {
  matches: (measured: Value, expected: Value) => boolean;
  show: (value: Value) => string;
}

export const LENGTH_COMPARER: PropertyComparer<number> = { matches: lengthsMatch, show: formatPx };
export const COLOR_COMPARER: PropertyComparer<string> = { matches: colorsMatch, show: (value) => value };
export const FONT_COMPARER: PropertyComparer<string> = {
  matches: (measured, expected) => normalizeFontFamily(measured) === normalizeFontFamily(expected),
  show: (value) => value,
};

// "높이 44px(기준 40px)" when the two differ, nothing when they match.
export function describeDifference<Value>(label: string, comparer: PropertyComparer<Value>, measured: Value, expected: Value): string | undefined {
  return comparer.matches(measured, expected) ? undefined : `${label} ${comparer.show(measured)}(기준 ${comparer.show(expected)})`;
}
