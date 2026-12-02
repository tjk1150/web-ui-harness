import type { Baseline } from '../../baseline/baseline.types.ts';
import {
  ARBITRARY_TEXT_PATTERN,
  CSS_WIDE_KEYWORDS,
  LENGTH_HINT_PREFIX,
  LENGTH_VALUE_PATTERN,
  VAR_REFERENCE_PATTERN,
} from './font-size.constants.ts';

export type FontSizeVerdict = 'ok' | 'rawValue' | 'notRoleToken';

export interface FontSizeContext {
  // True in a file of an appearance layer.
  inAppearance: boolean;
  // Token names of the approved roles (`--text-label`), or undefined before anything is approved.
  roleTokens: ReadonlySet<string> | undefined;
}

export function roleTokensOf(baseline: Baseline | undefined): Set<string> | undefined {
  if (!baseline) return undefined;
  const tokens = baseline.roles.flatMap((role) => (role.token ? [role.token.startsWith('--') ? role.token : `--${role.token}`] : []));
  return new Set(tokens);
}

// Judges one font-size value (CHECK-01). Outside an appearance layer only a literal is wrong; inside it, only a role
// token is right. Before a baseline is approved there are no role tokens to compare, so any var() passes.
export function judgeFontSize(rawValue: string, context: FontSizeContext): FontSizeVerdict {
  const value = rawValue.replace(/!important\s*$/i, '').trim();
  if (CSS_WIDE_KEYWORDS.includes(value.toLowerCase())) return 'ok';
  const reference = VAR_REFERENCE_PATTERN.exec(value);
  if (!reference) return 'rawValue';
  if (!context.inAppearance || context.roleTokens === undefined) return 'ok';
  return context.roleTokens.has(reference[1]) ? 'ok' : 'notRoleToken';
}

export interface TailwindFontSize {
  value: string;
  // Offset of the `text-[` class inside the scanned text.
  index: number;
}

// The arbitrary text sizes in a class string. `text-[#fff]` is a color, so only a length (a number with a unit, or a
// value marked `length:`) counts.
export function findArbitraryFontSizes(text: string): TailwindFontSize[] {
  const found: TailwindFontSize[] = [];
  for (const match of text.matchAll(ARBITRARY_TEXT_PATTERN)) {
    const inner = match[1];
    const hinted = inner.startsWith(LENGTH_HINT_PREFIX);
    const value = hinted ? inner.slice(LENGTH_HINT_PREFIX.length) : inner;
    if (hinted || LENGTH_VALUE_PATTERN.test(value)) found.push({ value, index: match.index });
  }
  return found;
}
