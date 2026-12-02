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
