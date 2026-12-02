import type { HarnessFinding } from '../report/report.types.ts';
import { MESSAGE_DIGITS, RENDER_LENGTH_TOLERANCE_PX } from './render.constants.ts';
import type { RenderContext } from './render.types.ts';

export function formatPx(value: number): string {
  return `${Number(value.toFixed(MESSAGE_DIGITS))}px`;
}

// CHECK-06
export function lengthsMatch(measured: number, expected: number): boolean {
  return Math.abs(measured - expected) <= RENDER_LENGTH_TOLERANCE_PX;
}

// "rgb(45, 91, 227)", "rgba(0, 0, 0, 0)", "#2d5be3", "#fff" or "#2d5be380" as [red, green, blue, alpha], or undefined.
export function parseColor(value: string): [number, number, number, number] | undefined {
  const text = value.trim().toLowerCase();
  const functional = text.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (functional) {
    const alpha = functional[4] === undefined ? 1 : functional[4].endsWith('%') ? parseFloat(functional[4]) / 100 : parseFloat(functional[4]);
    return [Number(functional[1]), Number(functional[2]), Number(functional[3]), alpha];
  }
  const hex = text.match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (!hex) return undefined;
  const digits = hex[1].length <= 4 ? [...hex[1]].map((digit) => digit + digit).join('') : hex[1];
  const channel = (start: number) => parseInt(digits.slice(start, start + 2), 16);
  return [channel(0), channel(2), channel(4), digits.length === 8 ? Math.round((channel(6) / 255) * 1000) / 1000 : 1];
}

// CHECK-06: exactly the same color, written in any form.
export function colorsMatch(measured: string, expected: string): boolean {
  const left = parseColor(measured);
  const right = parseColor(expected);
  if (!left || !right) return measured.trim().toLowerCase() === expected.trim().toLowerCase();
  return left.every((part, index) => part === right[index]);
}

// A font-family list with quotes, case and spacing removed, so "Sans-Serif" and `"sans-serif"` match.
export function normalizeFontFamily(value: string): string {
  return value.split(',').map((name) => name.trim().replace(/^["']|["']$/g, '').toLowerCase()).join(',');
}

export function buttonLabel(size: string | null, variant: string | null): string {
  return `${size ?? '?'}/${variant ?? '?'}`;
}

export function finding(context: RenderContext, partial: Pick<HarnessFinding, 'rule' | 'policies' | 'message' | 'fix'> & { selector?: string }): HarnessFinding {
  const { selector, ...rest } = partial;
  return { stage: 'render', ...rest, location: { url: context.url, width: context.width, ...(selector ? { selector } : {}) } };
}
