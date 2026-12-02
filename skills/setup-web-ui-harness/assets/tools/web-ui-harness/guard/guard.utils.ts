import { realpathSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { INSTALLED_GUARD_SEGMENTS } from './guard.constants.ts';

export function asRecord(value: unknown): Readonly<Record<string, unknown>> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : undefined;
}

export function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

// Splits a shell line at ;, &&, ||, |, and newlines. Quotes are not tracked: over-splitting only widens what is checked.
export function splitSegments(command: string): string[] {
  return command
    .replace(/>\|/g, '>')
    .split(/\n|;|&&|\|\||\|/)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);
}

// Whitespace tokens with quotes, parentheses and backticks removed, so `bash -c "cp a b"` and `(cp a b)` read plainly.
export function tokenize(segment: string): string[] {
  return segment
    .split(/\s+/)
    .map((token) => token.replace(/["'`()]/g, '').replace(/^\$/, ''))
    .filter((token) => token.length > 0);
}

export function isFlag(token: string): boolean {
  return token.startsWith('-') && token.length > 1;
}

export function lastItem<Item>(items: readonly Item[]): Item | undefined {
  return items.length === 0 ? undefined : items[items.length - 1];
}

// The project root of an installed hook: the folder above tools/web-ui-harness/guard. Undefined when the hook runs
// from anywhere else, such as the harness source tree.
export function installedProjectRoot(moduleUrl: string): string | undefined {
  const folder = dirname(fileURLToPath(moduleUrl));
  const suffix = sep + INSTALLED_GUARD_SEGMENTS.join(sep);
  return folder.endsWith(suffix) ? resolve(folder.slice(0, -suffix.length) || sep) : undefined;
}

// The real path, with links resolved, of a path that may not exist yet: the nearest existing folder above it is
// resolved and the rest is joined back. Paths are compared after this, so /var and /private/var (or any linked
// folder) name the same place.
export function canonicalPath(path: string): string {
  const absolute = resolve(path);
  try {
    return realpathSync(absolute);
  } catch {
    const parent = dirname(absolute);
    return parent === absolute ? absolute : join(canonicalPath(parent), basename(absolute));
  }
}

